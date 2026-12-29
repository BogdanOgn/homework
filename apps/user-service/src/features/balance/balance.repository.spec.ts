import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { BALANCE_CREATED_TOPIC } from '@app/common';
import { BalanceTransaction, Prisma } from '@generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BalanceRepository } from './balance.repository.js';

const senderId = 'fe46a3d6-7f2a-41d4-b008-e7b8265c7de8';
const recipientId = '0b7c1f52-3a4e-4d8b-9c61-2f5e8a9d4b17';
const idempotencyKey = '6d2f8e4a-1b3c-4e5f-8a7b-9c0d1e2f3a4b';

const savedTransfer: BalanceTransaction = {
  id: 'a1b2c3d4-0000-4000-8000-000000000001',
  senderId,
  senderLogin: 'sender',
  senderOldBalance: new Prisma.Decimal(100),
  senderNewBalance: new Prisma.Decimal(50),
  recipientId,
  recipientLogin: 'recipient',
  sendedBalance: new Prisma.Decimal(50),
  idempotencyKey,
  createdAt: new Date('2026-10-23T12:00:00.000Z'),
};

const expectedResponse = {
  oldBalance: '100.00',
  newBalance: '50.00',
  senderLogin: 'sender',
  recipientLogin: 'recipient',
};

describe('BalanceRepository', () => {
  let balanceRepository: BalanceRepository;

  const tx = {
    balanceTransaction: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    outbox: {
      create: vi.fn(),
    },
    user: {
      findFirst: vi.fn(),
      updateManyAndReturn: vi.fn(),
    },
  };

  const runTransaction = (callback: (client: typeof tx) => Promise<unknown>) =>
    callback(tx);

  const prismaService = {
    $transaction: vi.fn(),
    balanceTransaction: {
      findUnique: vi.fn(),
    },
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    prismaService.$transaction.mockImplementation(runTransaction);

    const moduleRef = await Test.createTestingModule({
      providers: [
        BalanceRepository,
        {
          provide: PrismaService,
          useValue: prismaService,
        },
      ],
    }).compile();

    balanceRepository = moduleRef.get(BalanceRepository);
  });

  describe('balanceTransfer', () => {
    function mockNewTransfer(): void {
      tx.balanceTransaction.findUnique.mockResolvedValue(null);
      tx.balanceTransaction.create.mockResolvedValue(savedTransfer);
      tx.user.updateManyAndReturn
        .mockResolvedValueOnce([
          { id: senderId, login: 'sender', balance: new Prisma.Decimal(50) },
        ])
        .mockResolvedValueOnce([
          {
            id: recipientId,
            login: 'recipient',
            balance: new Prisma.Decimal(50),
          },
        ]);
    }

    it('saves the transfer notification in the same transaction', async () => {
      mockNewTransfer();

      await balanceRepository.balanceTransfer(
        senderId,
        recipientId,
        '50.00',
        idempotencyKey,
      );

      expect(prismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.outbox.create).toHaveBeenCalledExactlyOnceWith({
        data: {
          topic: BALANCE_CREATED_TOPIC,
          payload: {
            eventId: savedTransfer.id,
            fromUserId: senderId,
            toUserId: recipientId,
            amount: '50.00',
            occurredAt: savedTransfer.createdAt.toISOString(),
          },
        },
      });
    });

    it('rejects the transfer if the outbox write fails', async () => {
      mockNewTransfer();
      const error = new Error('Outbox write failed');
      tx.outbox.create.mockRejectedValueOnce(error);

      await expect(
        balanceRepository.balanceTransfer(
          senderId,
          recipientId,
          '50.00',
          idempotencyKey,
        ),
      ).rejects.toBe(error);
    });

    it('replays a saved transfer even when the recipient is no longer active', async () => {
      tx.balanceTransaction.findUnique.mockResolvedValue(savedTransfer);
      tx.user.findFirst.mockResolvedValue(null);

      const result = await balanceRepository.balanceTransfer(
        senderId,
        recipientId,
        '50.00',
        idempotencyKey,
      );

      expect(result).toEqual({ isReplay: true, response: expectedResponse });
      expect(tx.balanceTransaction.findUnique).toHaveBeenCalledWith({
        where: { senderId_idempotencyKey: { senderId, idempotencyKey } },
      });
      expect(tx.user.findFirst).not.toHaveBeenCalled();
      expect(tx.user.updateManyAndReturn).not.toHaveBeenCalled();
      expect(tx.balanceTransaction.create).not.toHaveBeenCalled();
      expect(tx.outbox.create).not.toHaveBeenCalled();
    });

    it('rejects a changed amount for the same key before updating balances', async () => {
      tx.balanceTransaction.findUnique.mockResolvedValue(savedTransfer);

      await expect(
        balanceRepository.balanceTransfer(
          senderId,
          recipientId,
          '51.00',
          idempotencyKey,
        ),
      ).resolves.toEqual({ idempotencyKeyException: true });
      expect(tx.user.updateManyAndReturn).not.toHaveBeenCalled();
      expect(tx.balanceTransaction.create).not.toHaveBeenCalled();
      expect(tx.outbox.create).not.toHaveBeenCalled();
    });

    it('aborts a new transfer when the recipient is no longer active', async () => {
      tx.balanceTransaction.findUnique.mockResolvedValue(null);
      tx.user.updateManyAndReturn
        .mockResolvedValueOnce([{ id: senderId }])
        .mockResolvedValueOnce([]);
      tx.user.findFirst.mockResolvedValue(null);

      const result = await balanceRepository.balanceTransfer(
        senderId,
        recipientId,
        '50.00',
        idempotencyKey,
      );

      expect(result).toEqual({ recipientNotFound: true });
      expect(tx.balanceTransaction.create).not.toHaveBeenCalled();
      expect(tx.outbox.create).not.toHaveBeenCalled();
    });

    it('returns the saved transfer after a concurrent unique constraint conflict', async () => {
      mockNewTransfer();

      prismaService.$transaction
        .mockImplementationOnce(runTransaction)
        .mockRejectedValueOnce(
          new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
            code: 'P2002',
            clientVersion: 'test',
          }),
        );
      prismaService.balanceTransaction.findUnique.mockResolvedValue(
        savedTransfer,
      );

      const [first, second] = await Promise.all([
        balanceRepository.balanceTransfer(
          senderId,
          recipientId,
          '50.00',
          idempotencyKey,
        ),
        balanceRepository.balanceTransfer(
          senderId,
          recipientId,
          '50.00',
          idempotencyKey,
        ),
      ]);

      expect(first).toEqual({
        isReplay: false,
        response: expectedResponse,
        transaction: savedTransfer,
      });
      expect(second).toEqual({ isReplay: true, response: expectedResponse });
      expect(tx.user.updateManyAndReturn).toHaveBeenCalledTimes(2);
      expect(tx.balanceTransaction.create).toHaveBeenCalledTimes(1);
      expect(tx.outbox.create).toHaveBeenCalledTimes(1);
    });
  });
});

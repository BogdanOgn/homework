import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { createCache } from 'cache-manager';
import { BALANCE_CREATED_TOPIC, NOTIFICATION_SERVICE } from '@app/common';
import { Prisma } from '@generated/prisma/client.js';
import { UserCacheService } from '@features/user/user-cache.service.js';
import { BalanceService } from './balance.service.js';
import { BalanceRepository } from './balance.repository.js';

const senderId = 'fe46a3d6-7f2a-41d4-b008-e7b8265c7de8';
const recipientId = '0b7c1f52-3a4e-4d8b-9c61-2f5e8a9d4b17';
const idempotencyKey = '6d2f8e4a-1b3c-4e5f-8a7b-9c0d1e2f3a4b';
const dto = { recipientId, balance: '1.00' };
const transfer = {
  oldBalance: '5.00',
  newBalance: '4.00',
  senderLogin: 'Alice',
  recipientLogin: 'Bob',
};

describe('BalanceService', () => {
  let service: BalanceService;
  let cache: ReturnType<typeof createCache>;
  let userCache: UserCacheService;
  const notificationClient = { emit: vi.fn() };
  const repository = {
    balanceTransfer: vi.fn<BalanceRepository['balanceTransfer']>(),
    getBalanceTransferHistory:
      vi.fn<BalanceRepository['getBalanceTransferHistory']>(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    cache = createCache();
    const moduleRef = await Test.createTestingModule({
      providers: [
        BalanceService,
        { provide: NOTIFICATION_SERVICE, useValue: notificationClient },
        UserCacheService,
        { provide: CACHE_MANAGER, useValue: cache },
        { provide: BalanceRepository, useValue: repository },
      ],
    }).compile();
    service = moduleRef.get(BalanceService);
    userCache = moduleRef.get(UserCacheService);
  });

  it('passes the exact amount and changes both profile versions after a transfer', async () => {
    repository.balanceTransfer.mockResolvedValue({
      isReplay: false,
      transaction: {
        id: 'a1b2c3d4-0000-4000-8000-000000000001',
        senderId,
        recipientId,
        idempotencyKey,
        senderLogin: transfer.senderLogin,
        recipientLogin: transfer.recipientLogin,
        senderOldBalance: new Prisma.Decimal(transfer.oldBalance),
        senderNewBalance: new Prisma.Decimal(transfer.newBalance),
        sendedBalance: new Prisma.Decimal(dto.balance),
        createdAt: new Date('2026-10-23T03:00:00.000Z'),
      },
      response: transfer,
    });
    await expect(
      service.balanceTransfer(dto, senderId, idempotencyKey),
    ).resolves.toEqual(transfer);
    expect(repository.balanceTransfer).toHaveBeenCalledWith(
      senderId,
      recipientId,
      '1.00',
      idempotencyKey,
    );
    expect(notificationClient.emit).toHaveBeenCalledExactlyOnceWith(
      BALANCE_CREATED_TOPIC,
      {
        eventId: 'a1b2c3d4-0000-4000-8000-000000000001',
        fromUserId: senderId,
        toUserId: recipientId,
        amount: '1.00',
        occurredAt: '2026-10-23T03:00:00.000Z',
      },
    );
    for (const id of [senderId, recipientId]) {
      expect(await cache.get(`user:${id}:version`)).toBeTypeOf('string');
    }
    expect(await cache.get('user:list')).toBeTypeOf('string');
  });

  it('rejects transfers to self before accessing accounts', async () => {
    await expect(
      service.balanceTransfer(dto, recipientId, idempotencyKey),
    ).rejects.toThrow(BadRequestException);
    expect(repository.balanceTransfer).not.toHaveBeenCalled();
  });

  it('returns the saved response on replay without invalidating the cache', async () => {
    const invalidate = vi.spyOn(userCache, 'invalidate');
    repository.balanceTransfer.mockResolvedValue({
      isReplay: true,
      response: transfer,
    });

    await expect(
      service.balanceTransfer(dto, senderId, idempotencyKey),
    ).resolves.toEqual(transfer);
    expect(invalidate).not.toHaveBeenCalled();
    expect(notificationClient.emit).not.toHaveBeenCalled();
  });

  it.each([
    [{ balanceException: true }, BadRequestException],
    [{ recipientBalanceExceeded: true }, ConflictException],
    [{ idempotencyKeyException: true }, ConflictException],
    [{ isConflict: true }, ConflictException],
    [{ recipientNotFound: true }, NotFoundException],
    [{ senderNotFound: true }, NotFoundException],
  ] as const)(
    'maps %o without invalidating the cache',
    async (result, error) => {
      repository.balanceTransfer.mockResolvedValue(result);
      await expect(
        service.balanceTransfer(dto, senderId, idempotencyKey),
      ).rejects.toThrow(error);
      expect(notificationClient.emit).not.toHaveBeenCalled();
      expect(await cache.get('user:list')).toBeUndefined();
    },
  );

  it('scopes history to the signed-in user', async () => {
    const history = { history: [], total: 0, page: 1, pageSize: 5, pages: 0 };
    repository.getBalanceTransferHistory.mockResolvedValue(history);
    await expect(
      service.balanceTransferHistory({ pageSize: 5 }, senderId),
    ).resolves.toEqual(history);
    expect(repository.getBalanceTransferHistory).toHaveBeenCalledWith(
      { pageSize: 5 },
      senderId,
    );
  });
});

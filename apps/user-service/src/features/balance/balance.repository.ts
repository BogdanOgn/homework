import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

import { BalanceTransaction, Prisma } from '@generated/prisma/client.js';

import { transactionWithRetry } from '../../common/helpers/transaction-with-retry.helper.js';
import { MAX_BALANCE } from './constants/balance.constant.js';
import {
  BalanceTransferResult,
  ExistingTransferResult,
  IBalanceTransferResponse,
} from './types/balance.types.js';
import { BalanceTransferHistoryFiltersDto } from './dto/balance-transfer-history-filters.dto.js';
import { BalanceTransferHistoryListResponseDto } from './dto/balance-transfer-history-list-response.dto.js';
import { SORT_ORDER } from '@common/enums/sort-order.enum.js';
import { SORT_BY_BALANCE_TRANSFERS } from '@common/enums/sort-by.enum.js';
import { BALANCE_CREATED_TOPIC } from '@app/common';

class TransferRecipientNotFoundError extends Error {}
class TransferRecipientBalanceExceededError extends Error {}

@Injectable()
export class BalanceRepository {
  constructor(private readonly prismaService: PrismaService) {}

  async balanceTransfer(
    senderId: string,
    recipientId: string,
    amount: string,
    idempotencyKey: string,
  ): Promise<BalanceTransferResult> {
    const sendedBalance = new Prisma.Decimal(amount);
    try {
      return await transactionWithRetry(() => {
        return this.prismaService.$transaction(
          async (tx) => {
            const existingTransfer = await this.getExistingTransfer(
              tx,
              senderId,
              recipientId,
              sendedBalance,
              idempotencyKey,
            );

            if (existingTransfer) {
              return existingTransfer;
            }

            const [senderUpdated] = await tx.user.updateManyAndReturn({
              data: {
                balance: { decrement: sendedBalance },
              },
              where: {
                id: senderId,
                deletedAt: null,
                balance: { gte: sendedBalance },
              },
            });

            if (!senderUpdated) {
              const sender = await tx.user.findFirst({
                where: { id: senderId, deletedAt: null },
              });
              return sender
                ? { balanceException: true }
                : { senderNotFound: true };
            }

            const [recipientUpdated] = await tx.user.updateManyAndReturn({
              data: {
                balance: {
                  increment: sendedBalance,
                },
              },
              where: {
                id: recipientId,
                deletedAt: null,
                balance: { lte: MAX_BALANCE.minus(sendedBalance) },
              },
            });

            if (!recipientUpdated) {
              const recipient = await tx.user.findFirst({
                where: { id: recipientId, deletedAt: null },
                select: { id: true },
              });

              if (!recipient) {
                throw new TransferRecipientNotFoundError();
              }

              throw new TransferRecipientBalanceExceededError();
            }

            const balanceHistory = await tx.balanceTransaction.create({
              data: {
                senderId: senderUpdated.id,
                senderLogin: senderUpdated.login,
                senderOldBalance: senderUpdated.balance.plus(sendedBalance),
                senderNewBalance: senderUpdated.balance,
                recipientId: recipientUpdated.id,
                recipientLogin: recipientUpdated.login,
                sendedBalance,
                idempotencyKey,
              },
            });

            const notificationEvent = {
              eventId: balanceHistory.id,
              fromUserId: balanceHistory.senderId,
              toUserId: balanceHistory.recipientId,
              amount: balanceHistory.sendedBalance.toFixed(2),
              occurredAt: balanceHistory.createdAt.toISOString(),
            };

            await tx.outbox.create({
              data: {
                topic: BALANCE_CREATED_TOPIC,
                payload: notificationEvent,
              },
            });

            return {
              isReplay: false,
              transaction: balanceHistory,
              response: this.transferResponse(balanceHistory),
            };
          },
          {
            maxWait: 5000,
            timeout: 10000,
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          },
        );
      });
    } catch (error: unknown) {
      if (error instanceof TransferRecipientNotFoundError) {
        return { recipientNotFound: true };
      }
      if (error instanceof TransferRecipientBalanceExceededError) {
        return { recipientBalanceExceeded: true };
      }

      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          const existingTransfer = await this.getExistingTransfer(
            this.prismaService,
            senderId,
            recipientId,
            sendedBalance,
            idempotencyKey,
          );

          if (existingTransfer) {
            return existingTransfer;
          }
        }
      }

      throw error;
    }
  }

  async getBalanceTransferHistory(
    filters: BalanceTransferHistoryFiltersDto,
    userId: string,
  ): Promise<BalanceTransferHistoryListResponseDto> {
    const pageSize = filters.pageSize ?? 10;
    const page = filters.page ?? 1;

    const where: Prisma.BalanceTransactionWhereInput = {
      AND: [
        { OR: [{ senderId: userId }, { recipientId: userId }] },
        {
          OR: [
            {
              senderLogin: {
                contains: filters.search,
                mode: 'insensitive',
              },
            },
            {
              recipientLogin: {
                contains: filters.search,
                mode: 'insensitive',
              },
            },
          ],
        },
      ],
      sendedBalance: {
        gte: filters.minBalance,
        lte: filters.maxBalance,
      },
    };

    const orderBy = {
      [filters.sortBy ?? SORT_BY_BALANCE_TRANSFERS.CREATED_AT]:
        filters.sortOrder ?? SORT_ORDER.ASC,
    };

    const [total, history] = await Promise.all([
      this.prismaService.balanceTransaction.count({
        where,
      }),
      this.prismaService.balanceTransaction.findMany({
        omit: {
          idempotencyKey: true,
        },
        where,
        take: pageSize,
        skip: (page - 1) * pageSize,
        orderBy,
      }),
    ]);

    return {
      history: history.map(
        ({ senderOldBalance, senderNewBalance, sendedBalance, ...entry }) => {
          const transfer = {
            ...entry,
            sendedBalance: sendedBalance.toFixed(2),
          };

          if (userId !== entry.senderId) {
            return transfer;
          }

          return {
            ...transfer,
            senderOldBalance: senderOldBalance.toFixed(2),
            senderNewBalance: senderNewBalance.toFixed(2),
          };
        },
      ),
      total,
      pageSize,
      page,
      pages: total > 0 ? Math.ceil(total / pageSize) : 0,
    };
  }

  private transferResponse(data: BalanceTransaction): IBalanceTransferResponse {
    return {
      oldBalance: data.senderOldBalance.toFixed(2),
      newBalance: data.senderNewBalance.toFixed(2),
      senderLogin: data.senderLogin,
      recipientLogin: data.recipientLogin,
    };
  }

  private async getExistingTransfer(
    client: Prisma.TransactionClient,
    senderId: string,
    recipientId: string,
    sendedBalance: Prisma.Decimal,
    idempotencyKey: string,
  ): Promise<ExistingTransferResult> {
    const existingTransaction = await client.balanceTransaction.findUnique({
      where: {
        senderId_idempotencyKey: {
          senderId,
          idempotencyKey,
        },
      },
    });

    if (!existingTransaction) return null;

    if (
      existingTransaction.recipientId !== recipientId ||
      !existingTransaction.sendedBalance.equals(sendedBalance)
    ) {
      return { idempotencyKeyException: true };
    }

    return {
      isReplay: true,
      response: this.transferResponse(existingTransaction),
    };
  }
}

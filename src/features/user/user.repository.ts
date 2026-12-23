import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  AuthorizedUser,
  deletedAvatarPaths,
  findAllAvatarsProps,
  IBalanceTransferResponse,
  ICreateUserData,
  UpdateUserData,
  UserResponse,
  UserResponseWithPassword,
  UserUploadAvatarResponse,
} from './types/user.types.js';
import { UsersFiltersDto } from './dto/users-filters.dto.js';
import { UsersListResponseDto } from './dto/users-list-response.dto.js';
import {
  SORT_BY_BALANCE_TRANSFERS,
  SORT_BY_USERS,
} from './enums/sort-by.enum.js';
import { SORT_ORDER } from './enums/sort-order.enum.js';
import { UserActiveFiltersDto } from './dto/user-active-filters.dto.js';
import { BalanceTransaction, Prisma } from '@generated/prisma/client.js';
import { UserBalanceTransferHistoryFiltersDto } from './dto/user-balance-transfer-history-filters.dto.js';
import { UserBalanceTransferHistoryListResponseDto } from './dto/user-balance-transfer-history-list-response.dto.js';
import { type ConfigType } from '@nestjs/config';
import {
  AVATAR_RESTORE_MAX_RETRY,
  AVATAR_UPLOAD_MAX_RETRY,
} from './constants/max-retry.constant.js';
import { transactionWithRetry } from '../../common/helpers/transaction-with-retry.helper.js';
import { avatarCleanupConfig } from '@configs/avatar-cleanup.config.js';
import { MAX_BALANCE } from './constants/balance.constant.js';

class TransferRecipientNotFoundError extends Error {}
class TransferRecipientBalanceExceededError extends Error {}

@Injectable()
export class UserRepository {
  private readonly AVATARS_DELETED_TTL: number;
  private readonly AVATAR_CLEANUP_MS: number;
  constructor(
    @Inject(avatarCleanupConfig.KEY)
    avatarCleanupEnv: ConfigType<typeof avatarCleanupConfig>,
    private readonly prismaService: PrismaService,
  ) {
    this.AVATARS_DELETED_TTL = avatarCleanupEnv.avatarsDeletedTtl;
    this.AVATAR_CLEANUP_MS = avatarCleanupEnv.avatarsCleanupMs;
  }

  async create(
    dto: ICreateUserData,
  ): Promise<UserResponse | { userConflict: true }> {
    const user = await this.prismaService.user
      .create({
        omit: {
          password: true,
        },
        data: dto,
      })
      .catch((error: unknown) => this.throwUserWriteError(error));

    return user;
  }

  async findMany(filters: UsersFiltersDto): Promise<UsersListResponseDto> {
    const pageSize = filters.pageSize ?? 10;
    const page = filters.page ?? 1;

    const orderBy = {
      [filters.sortBy ?? SORT_BY_USERS.LOGIN]:
        filters.sortOrder ?? SORT_ORDER.ASC,
    };

    const where = {
      login: {
        contains: filters.search,
        mode: 'insensitive',
      },
      deletedAt: null,
    } as const;

    const [total, users] = await Promise.all([
      this.prismaService.user.count({ where }),
      this.prismaService.user.findMany({
        omit: {
          password: true,
          role: true,
          balance: true,
          email: true,
        },
        where,
        include: {
          avatars: {
            where: {
              deletedAt: null,
            },
          },
        },
        take: pageSize,
        skip: (page - 1) * pageSize,
        orderBy,
      }),
    ]);

    return {
      users,
      total,
      pageSize,
      page,
      pages: total > 0 ? Math.ceil(total / pageSize) : 0,
    };
  }

  async findByEmail(email: string): Promise<UserResponse | null> {
    const user = await this.prismaService.user.findUnique({
      omit: {
        password: true,
      },
      where: { email },
      include: {
        avatars: true,
      },
    });

    return user;
  }

  async findByLogin(login: string): Promise<UserResponse | null> {
    const user = await this.prismaService.user.findUnique({
      omit: {
        password: true,
      },
      where: { login },
      include: {
        avatars: true,
      },
    });

    return user;
  }

  async findByLoginWithPassword(
    login: string,
  ): Promise<UserResponseWithPassword | null> {
    const user = await this.prismaService.user.findUnique({
      where: { login, deletedAt: null },
    });

    return user;
  }

  async findById(id: string): Promise<UserResponse | null> {
    const user = await this.prismaService.user.findUnique({
      omit: {
        password: true,
      },
      where: { id, deletedAt: null },
      include: {
        avatars: {
          where: {
            deletedAt: null,
          },
        },
      },
    });

    return user;
  }

  async findByIdWithPassword(
    id: string,
  ): Promise<UserResponseWithPassword | null> {
    const user = await this.prismaService.user.findUnique({
      where: { id, deletedAt: null },
      include: {
        avatars: {
          where: {
            deletedAt: null,
          },
        },
      },
    });

    return user;
  }

  async findAuthorizationUser(id: string): Promise<AuthorizedUser | null> {
    return this.prismaService.user.findUnique({
      where: { id, deletedAt: null },
      select: { id: true, role: true },
    });
  }

  async softDeletewithToken(id: string): Promise<void> {
    await this.prismaService.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          deletedAt: new Date(),
        },
      });
      await tx.refreshToken.deleteMany({
        where: { userId: id },
      });
    });
  }

  async update(
    id: string,
    dto: UpdateUserData,
  ): Promise<UserResponse | { userConflict: true }> {
    const user = await this.prismaService.user
      .update({
        omit: {
          password: true,
        },
        where: { id },
        data: {
          login: dto.login,
          email: dto.email,
          aboutDescription: dto.aboutDescription,
          age: dto.age,
        },
        include: {
          avatars: true,
        },
      })
      .catch((error: unknown) => this.throwUserWriteError(error));

    return user;
  }

  async updatePassword(
    id: string,
    oldPassword: string,
    hashedPassword: string,
  ): Promise<UserResponse | null> {
    const [user] = await this.prismaService.user.updateManyAndReturn({
      omit: {
        password: true,
      },
      where: { id, deletedAt: null, password: oldPassword },
      data: {
        password: hashedPassword,
      },
    });

    return user ?? null;
  }

  async findAvatarsByUserId({
    userId,
    filters,
  }: findAllAvatarsProps): Promise<UserUploadAvatarResponse[]> {
    const hasDeleted = filters?.hasDeleted ? {} : { deletedAt: null };

    const avatars = await this.prismaService.avatar.findMany({
      where: {
        userId,
        ...hasDeleted,
      },
    });

    return avatars;
  }

  async findDeletedAvatarById(
    avatarId: string,
    userId: string,
  ): Promise<UserUploadAvatarResponse | null> {
    const avatar = await this.prismaService.avatar.findFirst({
      where: {
        id: avatarId,
        userId,
        deletedAt: { not: null, gt: this.getAvatarTTLCondition() },
      },
    });

    return avatar;
  }

  async avatarUpload(
    userId: string,
    path: string,
  ): Promise<
    | UserUploadAvatarResponse
    | { hasLimit: true }
    | { isConflict: true }
    | { userNotFound: true }
  > {
    return transactionWithRetry(() => {
      return this.prismaService.$transaction(
        async (tx) => {
          const [user] = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM users
            WHERE id = ${userId} AND deleted_at IS NULL
            FOR UPDATE
          `;

          if (!user) {
            return { userNotFound: true };
          }

          const totalAvatars = await tx.avatar.count({
            where: { userId, deletedAt: null },
          });

          if (totalAvatars >= 5) {
            return { hasLimit: true };
          }

          const avatar = await tx.avatar.create({
            data: {
              userId,
              path,
            },
          });

          return avatar;
        },
        {
          maxWait: 5000,
          timeout: 10000,
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    }, AVATAR_UPLOAD_MAX_RETRY);
  }

  async avatarSoftDelete(
    avatarId: string,
    userId: string,
  ): Promise<{ count: number }> {
    return await this.prismaService.avatar.updateMany({
      where: {
        id: avatarId,
        userId,
        deletedAt: null,
      },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  async avatarRestore(
    avatarId: string,
    userId: string,
  ): Promise<
    | UserUploadAvatarResponse
    | { hasLimit: true }
    | { isConflict: true }
    | { avatarNotFound: true }
  > {
    return transactionWithRetry(() => {
      return this.prismaService.$transaction(
        async (tx) => {
          const totalAvatars = await tx.avatar.count({
            where: {
              userId,
              deletedAt: null,
            },
          });

          if (totalAvatars >= 5) {
            return { hasLimit: true };
          }

          const [avatar] = await tx.avatar.updateManyAndReturn({
            where: {
              id: avatarId,
              userId,
              deletedAt: { not: null, gt: this.getAvatarTTLCondition() },
              cleanupStartedAt: null,
            },
            data: {
              deletedAt: null,
            },
          });

          if (!avatar) {
            return { avatarNotFound: true };
          }

          return avatar;
        },
        {
          maxWait: 5000,
          timeout: 10000,
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    }, AVATAR_RESTORE_MAX_RETRY);
  }

  async findAllPathsDeletedAvatar(take: number): Promise<deletedAvatarPaths[]> {
    const where = {
      deletedAt: { not: null, lte: this.getAvatarTTLCondition() },
      OR: [
        { cleanupStartedAt: null },
        { cleanupStartedAt: { lte: this.getAvatarCleanupMs() } },
      ],
    };

    const deletedAvatars = await this.prismaService.avatar.findMany({
      where,
      take,
      orderBy: {
        id: SORT_ORDER.ASC,
      },
    });

    const cleanupStartedAt = new Date();

    const updatedAvatars = await this.prismaService.avatar.updateManyAndReturn({
      where: {
        ...where,
        id: { in: deletedAvatars.map(({ id }) => id) },
      },
      data: { cleanupStartedAt },
      select: { id: true, path: true },
    });

    return updatedAvatars.map(({ id, path }) => ({
      id,
      Key: path,
      cleanupStartedAt,
    }));
  }

  async clearAllDeletedAvatar(
    ids: string[],
    cleanupStartedAt: Date,
  ): Promise<void> {
    await this.prismaService.avatar.deleteMany({
      where: {
        id: { in: ids },
        cleanupStartedAt,
        deletedAt: { not: null },
      },
    });
  }

  async findActiveUsers(
    filters: UserActiveFiltersDto,
  ): Promise<UsersListResponseDto> {
    const pageSize = filters.pageSize ?? 10;
    const page = filters.page ?? 1;

    const usersWithAvatars = await this.prismaService.avatar.groupBy({
      by: ['userId'],
      where: { deletedAt: null },
      having: {
        id: { _count: { gt: 2 } },
      },
    });

    const usersIdsWithAvatars = usersWithAvatars.map((user) => user.userId);

    const where: Prisma.UserWhereInput = {
      id: {
        in: usersIdsWithAvatars,
      },
      aboutDescription: { not: null, notIn: [''] },
      deletedAt: null,
      age: {
        gte: filters.minAge,
        lte: filters.maxAge,
      },
    };

    const [total, users] = await Promise.all([
      this.prismaService.user.count({ where }),
      this.prismaService.user.findMany({
        omit: {
          password: true,
          role: true,
          balance: true,
          email: true,
        },
        where,

        include: {
          avatars: {
            where: {
              deletedAt: null,
            },
            orderBy: {
              createdAt: SORT_ORDER.ASC,
            },
            take: -1,
          },
        },

        take: pageSize,
        skip: (page - 1) * pageSize,
      }),
    ]);

    return {
      users,
      total,
      pageSize,
      page,
      pages: total > 0 ? Math.ceil(total / pageSize) : 0,
    };
  }

  async balanceTransfer(
    senderId: string,
    recipientId: string,
    amount: string,
    idempotencyKey: string,
  ): Promise<
    | IBalanceTransferResponse
    | { balanceException: true }
    | { idempotencyKeyException: true }
    | { senderNotFound: true }
    | { recipientNotFound: true }
    | { isConflict: true }
    | { recipientBalanceExceeded: true }
  > {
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

            return this.transferResponse(balanceHistory);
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
    filters: UserBalanceTransferHistoryFiltersDto,
    userId: string,
  ): Promise<UserBalanceTransferHistoryListResponseDto> {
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
  ): Promise<
    IBalanceTransferResponse | { idempotencyKeyException: true } | null
  > {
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

    return this.transferResponse(existingTransaction);
  }

  private getAvatarTTLCondition(): Date {
    return new Date(Date.now() - Number(this.AVATARS_DELETED_TTL));
  }

  private getAvatarCleanupMs(): Date {
    return new Date(Date.now() - Number(this.AVATAR_CLEANUP_MS));
  }

  private throwUserWriteError(error: unknown): { userConflict: true } {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return { userConflict: true };
    }
    throw error;
  }
}

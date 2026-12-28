import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

import { type ConfigType } from '@nestjs/config';
import {
  AVATAR_RESTORE_MAX_RETRY,
  AVATAR_UPLOAD_MAX_RETRY,
} from './constants/max-retry.constant.js';
import { MAX_ACTIVE_AVATARS } from './constants/avatar.constant.js';
import { SORT_ORDER } from '@common/enums/sort-order.enum.js';
import { Prisma } from '@generated/prisma/client.js';
import {
  AvatarRestoreResult,
  AvatarUploadResult,
  DeletedAvatarPaths,
  FindAllAvatarsProps,
  UploadAvatarResponse,
} from './types/avatar.types.js';
import { avatarCleanupConfig } from '@config/avatar-cleanup.config.js';
import { transactionWithRetry } from '@common/helpers/transaction-with-retry.helper.js';

@Injectable()
export class AvatarRepository {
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

  async findAvatarsByUserId({
    userId,
    filters,
  }: FindAllAvatarsProps): Promise<UploadAvatarResponse[]> {
    const hasDeleted = filters?.hasDeleted ? {} : { deletedAt: null };

    const avatars = await this.prismaService.avatar.findMany({
      where: {
        userId,
        ...hasDeleted,
        user: { deletedAt: null },
      },
    });

    return avatars;
  }

  async findDeletedAvatarById(
    avatarId: string,
    userId: string,
  ): Promise<UploadAvatarResponse | null> {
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
  ): Promise<AvatarUploadResult> {
    return transactionWithRetry(() => {
      return this.prismaService.$transaction(
        async (tx) => {
          const user = await this.lockActiveUser(tx, userId);
          if (!user) {
            return { userNotFound: true };
          }

          const totalAvatars = await tx.avatar.count({
            where: { userId, deletedAt: null },
          });

          if (totalAvatars >= MAX_ACTIVE_AVATARS) {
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
  ): Promise<AvatarRestoreResult> {
    return transactionWithRetry(() => {
      return this.prismaService.$transaction(
        async (tx) => {
          const user = await this.lockActiveUser(tx, userId);
          if (!user) {
            return { userNotFound: true };
          }

          const totalAvatars = await tx.avatar.count({
            where: {
              userId,
              deletedAt: null,
            },
          });

          if (totalAvatars >= MAX_ACTIVE_AVATARS) {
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

  async findAllPathsDeletedAvatar(take: number): Promise<DeletedAvatarPaths[]> {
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

  private getAvatarTTLCondition(): Date {
    return new Date(Date.now() - this.AVATARS_DELETED_TTL);
  }

  private getAvatarCleanupMs(): Date {
    return new Date(Date.now() - this.AVATAR_CLEANUP_MS);
  }

  private async lockActiveUser(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<{ id: string } | undefined> {
    const [user] = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM users
            WHERE id = ${userId} AND deleted_at IS NULL
            FOR UPDATE
          `;

    return user;
  }
}

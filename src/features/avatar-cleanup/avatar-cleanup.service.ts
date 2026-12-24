import { ClsService } from 'nestjs-cls';
import { randomUUID } from 'node:crypto';
import { ImagesService } from '@features/images/images.service.js';
import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import type {
  CleanupQueue,
  RemovedAvatarsResponse,
} from './types/avatar.types.js';
import { type ConfigType } from '@nestjs/config';
import { CronJob } from 'cron';
import { AvatarService } from '@features/avatar/avatar.service.js';
import { avatarCleanupConfig } from '@config/avatar-cleanup.config.js';

@Injectable()
export class AvatarCleanupService {
  private readonly AVATARS_DELETE_SIZE: number;
  private readonly AVATARS_CRON_EXPRESSION: string;
  private readonly AVATAR_CLEANUP_MS: number;

  constructor(
    @InjectQueue('avatars') private avatarsQueue: CleanupQueue,
    @Inject(avatarCleanupConfig.KEY)
    avatarCleanupEnv: ConfigType<typeof avatarCleanupConfig>,
    private schedulerRegistry: SchedulerRegistry,
    private readonly avatarService: AvatarService,
    private readonly imagesService: ImagesService,
    private readonly cls: ClsService,
  ) {
    this.AVATARS_DELETE_SIZE = avatarCleanupEnv.avatarsDeleteSize;
    this.AVATARS_CRON_EXPRESSION = avatarCleanupEnv.avatarsCronExpression;
    this.AVATAR_CLEANUP_MS = avatarCleanupEnv.avatarsCleanupMs;
  }

  onModuleInit(): void {
    const job = new CronJob(this.AVATARS_CRON_EXPRESSION, () =>
      this.addCleanupQueue(),
    );

    this.schedulerRegistry.addCronJob('cleanup', job);
    job.start();
  }

  async addCleanupQueue(): Promise<void> {
    await this.avatarsQueue.add(
      'cleanup',
      {
        requestId: this.cls.getId() ?? randomUUID(),
      },
      {
        deduplication: { id: 'cleanup' },
        attempts: 5,
        backoff: { type: 'exponential', delay: +this.AVATAR_CLEANUP_MS },
        removeOnComplete: true,
      },
    );
  }

  async clearDeletedAvatars(): Promise<RemovedAvatarsResponse> {
    let removedAvatars = 0;

    while (true) {
      const avatars = await this.avatarService.findAllPathsDeletedAvatar(
        +this.AVATARS_DELETE_SIZE,
      );

      if (!avatars.length) break;

      const avatarPaths = avatars.map(({ Key }) => ({ Key }));

      const deletedAvatars = await this.imagesService.removeManyImage({
        paths: avatarPaths,
      });

      const deletedKeys = new Set(deletedAvatars.deleted);

      const confirmedAvatars = avatars.filter(({ Key }) =>
        deletedKeys.has(Key),
      );

      if (confirmedAvatars.length) {
        const ids = confirmedAvatars.map(({ id }) => id);
        await this.avatarService.clearAllDeletedAvatar(
          ids,
          confirmedAvatars[0].cleanupStartedAt,
        );
      }
      if (confirmedAvatars.length < avatars.length) {
        throw new Error(
          `Failed remove avatars: ${avatars.length - confirmedAvatars.length}/${avatars.length} failed`,
        );
      }

      removedAvatars += confirmedAvatars.length;
    }

    return { deletedLength: removedAvatars };
  }
}

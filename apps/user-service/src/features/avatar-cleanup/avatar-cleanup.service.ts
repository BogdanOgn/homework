import { ClsService } from 'nestjs-cls';
import { randomUUID } from 'node:crypto';
import { ImagesService } from '@features/images/images.service.js';
import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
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
export class AvatarCleanupService implements OnModuleDestroy {
  private job?: CronJob;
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
    this.job = CronJob.from({
      cronTime: this.AVATARS_CRON_EXPRESSION,
      onTick: () => this.addCleanupQueue(),
      waitForCompletion: true,
    });
    this.schedulerRegistry.addCronJob('cleanup', this.job);
    this.job.start();
  }

  async onModuleDestroy(): Promise<void> {
    await this.job?.stop();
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
        backoff: { type: 'exponential', delay: this.AVATAR_CLEANUP_MS },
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

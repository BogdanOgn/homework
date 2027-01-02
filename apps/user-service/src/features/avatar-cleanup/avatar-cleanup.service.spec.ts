import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import type { ConfigType } from '@nestjs/config';
import { AvatarService } from '@features/avatar/avatar.service.js';
import { ImagesService } from '@features/images/images.service.js';
import type { DeletedAvatarPaths } from '@features/avatar/types/avatar.types.js';
import { AvatarCleanupService } from './avatar-cleanup.service.js';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import type { CleanupQueue } from './types/avatar.types.js';
import { avatarCleanupConfig } from '@config/avatar-cleanup.config.js';
import { ClsModule } from 'nestjs-cls';

const config: ConfigType<typeof avatarCleanupConfig> = {
  avatarsDeleteSize: 2,
  avatarsCronExpression: '0 3 * * *',
  avatarsDeletedTtl: 604_800_000,
  avatarsCleanupMs: 1_000,
  avatarsAbortSignalMs: 500,
};

const firstCleanupStartedAt = new Date('2026-10-23T03:00:00.000Z');
const secondCleanupStartedAt = new Date('2026-10-23T03:00:01.000Z');

const firstBatch: DeletedAvatarPaths[] = [
  {
    id: 'avatar-1',
    Key: 'avatars/avatar-1.png',
    cleanupStartedAt: firstCleanupStartedAt,
  },
  {
    id: 'avatar-2',
    Key: 'avatars/avatar-2.png',
    cleanupStartedAt: firstCleanupStartedAt,
  },
];

const secondBatch: DeletedAvatarPaths[] = [
  {
    id: 'avatar-3',
    Key: 'avatars/avatar-3.png',
    cleanupStartedAt: secondCleanupStartedAt,
  },
];

describe('AvatarCleanupService', () => {
  let avatarCleanupService: AvatarCleanupService;
  let avatarsQueue: CleanupQueue;
  let avatarService: AvatarService;
  let imagesService: ImagesService;
  let schedulerRegistry: SchedulerRegistry;

  beforeEach(async () => {
    vi.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      imports: [ClsModule.forRoot()],
      providers: [
        AvatarCleanupService,
        {
          provide: SchedulerRegistry,
          useValue: { addCronJob: vi.fn() },
        },
        {
          provide: getQueueToken('avatars'),
          useValue: {
            add: vi.fn(),
          },
        },
        {
          provide: avatarCleanupConfig.KEY,
          useValue: config,
        },
        {
          provide: AvatarService,
          useValue: {
            findAllPathsDeletedAvatar: vi.fn(),
            clearAllDeletedAvatar: vi.fn(),
          },
        },
        {
          provide: ImagesService,
          useValue: {
            removeManyImage: vi.fn(),
          },
        },
      ],
    }).compile();

    avatarCleanupService = moduleRef.get(AvatarCleanupService);
    avatarsQueue = moduleRef.get(getQueueToken('avatars'));
    avatarService = moduleRef.get(AvatarService);
    imagesService = moduleRef.get(ImagesService);
    schedulerRegistry = moduleRef.get(SchedulerRegistry);
  });

  describe('addCleanupQueue', () => {
    it('add cleanup job to queue with retry options', async () => {
      await avatarCleanupService.addCleanupQueue();

      expect(avatarsQueue.add).toHaveBeenCalledWith(
        'cleanup',
        { requestId: expect.any(String) as string },
        {
          deduplication: { id: 'cleanup' },
          attempts: 5,
          backoff: { type: 'exponential', delay: config.avatarsCleanupMs },
          removeOnComplete: true,
        },
      );
    });
  });

  describe('onModuleInit', () => {
    it('registers the cleanup schedule and stops it on shutdown', async () => {
      avatarCleanupService.onModuleInit();

      expect(schedulerRegistry.addCronJob).toHaveBeenCalledTimes(1);

      const [name, job] = vi.mocked(schedulerRegistry.addCronJob).mock.calls[0];

      expect(name).toBe('cleanup');
      expect(job).toBeInstanceOf(CronJob);
      expect(job.cronTime.source).toBe(config.avatarsCronExpression);

      expect(job.waitForCompletion).toBe(true);
      await avatarCleanupService.onModuleDestroy();
      expect(job.isActive).toBe(false);
    });
  });

  describe('clearDeletedAvatars', () => {
    it('return zero when there are no deleted avatars', async () => {
      vi.mocked(avatarService.findAllPathsDeletedAvatar).mockResolvedValue([]);

      await expect(avatarCleanupService.clearDeletedAvatars()).resolves.toEqual(
        { deletedLength: 0 },
      );

      expect(avatarService.findAllPathsDeletedAvatar).toHaveBeenCalledWith(2);
      expect(imagesService.removeManyImage).not.toHaveBeenCalled();
      expect(avatarService.clearAllDeletedAvatar).not.toHaveBeenCalled();
    });

    it('remove deleted avatars in batches until none left', async () => {
      vi.mocked(avatarService.findAllPathsDeletedAvatar)
        .mockResolvedValueOnce(firstBatch)
        .mockResolvedValueOnce(secondBatch)
        .mockResolvedValueOnce([]);
      vi.mocked(imagesService.removeManyImage)
        .mockResolvedValueOnce({
          deleted: ['avatars/avatar-1.png', 'avatars/avatar-2.png'],
          failed: [],
        })
        .mockResolvedValueOnce({
          deleted: ['avatars/avatar-3.png'],
          failed: [],
        });

      await expect(avatarCleanupService.clearDeletedAvatars()).resolves.toEqual(
        { deletedLength: 3 },
      );

      expect(avatarService.findAllPathsDeletedAvatar).toHaveBeenCalledTimes(3);
      expect(avatarService.findAllPathsDeletedAvatar).toHaveBeenCalledWith(2);

      expect(imagesService.removeManyImage).toHaveBeenNthCalledWith(1, {
        paths: [
          { Key: 'avatars/avatar-1.png' },
          { Key: 'avatars/avatar-2.png' },
        ],
      });
      expect(imagesService.removeManyImage).toHaveBeenNthCalledWith(2, {
        paths: [{ Key: 'avatars/avatar-3.png' }],
      });

      expect(avatarService.clearAllDeletedAvatar).toHaveBeenNthCalledWith(
        1,
        ['avatar-1', 'avatar-2'],
        firstCleanupStartedAt,
      );
      expect(avatarService.clearAllDeletedAvatar).toHaveBeenNthCalledWith(
        2,
        ['avatar-3'],
        secondCleanupStartedAt,
      );
    });

    it('clears only confirmed avatars and fails the job on partial S3 failure', async () => {
      vi.mocked(avatarService.findAllPathsDeletedAvatar).mockResolvedValueOnce(
        firstBatch,
      );
      vi.mocked(imagesService.removeManyImage).mockResolvedValueOnce({
        deleted: ['avatars/avatar-1.png'],
        failed: ['avatars/avatar-2.png'],
      });

      await expect(avatarCleanupService.clearDeletedAvatars()).rejects.toThrow(
        'Failed remove avatars',
      );

      expect(avatarService.clearAllDeletedAvatar).toHaveBeenCalledTimes(1);
      expect(avatarService.clearAllDeletedAvatar).toHaveBeenCalledWith(
        ['avatar-1'],
        firstCleanupStartedAt,
      );
    });

    it('throw when no files in batch were removed from s3', async () => {
      vi.mocked(avatarService.findAllPathsDeletedAvatar).mockResolvedValue(
        firstBatch,
      );
      vi.mocked(imagesService.removeManyImage).mockResolvedValue({
        deleted: [],
        failed: ['avatars/avatar-1.png', 'avatars/avatar-2.png'],
      });

      await expect(
        avatarCleanupService.clearDeletedAvatars(),
      ).rejects.toThrow();

      expect(imagesService.removeManyImage).toHaveBeenCalledTimes(1);
      expect(avatarService.clearAllDeletedAvatar).not.toHaveBeenCalled();
    });

    it('not clear avatars in db when files removal failed', async () => {
      vi.mocked(avatarService.findAllPathsDeletedAvatar).mockResolvedValue(
        firstBatch,
      );
      vi.mocked(imagesService.removeManyImage).mockRejectedValue(
        new Error('S3 error'),
      );

      await expect(avatarCleanupService.clearDeletedAvatars()).rejects.toThrow(
        'S3 error',
      );

      expect(avatarService.clearAllDeletedAvatar).not.toHaveBeenCalled();
    });
  });
});

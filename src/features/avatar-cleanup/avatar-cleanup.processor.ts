import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { AvatarCleanupService } from './avatar-cleanup.service.js';
import { Logger } from '@nestjs/common';
import { type CleanupJob } from './types/avatar.types.js';
import { CLS_ID, ClsService } from 'nestjs-cls';

@Processor('avatars')
export class AvatarsCleanupProcessor extends WorkerHost {
  private readonly logger = new Logger(AvatarsCleanupProcessor.name);

  constructor(
    private readonly avatarCleanupService: AvatarCleanupService,
    private readonly cls: ClsService,
  ) {
    super();
  }

  async process(job: CleanupJob): Promise<void> {
    if (job.name !== 'cleanup') return;

    await this.cls.runWith({ [CLS_ID]: job.data.requestId }, () =>
      this.avatarCleanupService.clearDeletedAvatars(),
    );
  }

  @OnWorkerEvent('active')
  onActive(job: CleanupJob): void {
    this.logger.log(
      { reqId: job.data.requestId, jobId: job.id },
      'Avatar cleanup started',
    );
  }

  @OnWorkerEvent('completed')
  onCompleted(job: CleanupJob): void {
    this.logger.log(
      { reqId: job.data.requestId, jobId: job.id },
      'Avatar cleanup completed',
    );
  }

  @OnWorkerEvent('failed')
  onFailed(job: CleanupJob | undefined, err: Error): void {
    if (!job) {
      this.logger.error('Cleanup job is unavailable');
      return;
    }
    this.logger.error(
      {
        reqId: job.data.requestId,
        jobId: job.id,
        errorName: err.name,
      },
      'Avatar cleanup failed',
    );
  }
}

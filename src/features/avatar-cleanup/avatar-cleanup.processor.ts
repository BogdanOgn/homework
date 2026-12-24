import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { AvatarCleanupService } from './avatar-cleanup.service.js';
import { Logger } from '@nestjs/common';
import { type CleanupJob } from './types/avatar.types.js';

@Processor('avatars')
export class AvatarsCleanupProcessor extends WorkerHost {
  private readonly logger = new Logger(AvatarsCleanupProcessor.name);

  constructor(private readonly avatarCleanupService: AvatarCleanupService) {
    super();
  }

  async process(job: CleanupJob): Promise<void> {
    if (job.name === 'cleanup') {
      await this.avatarCleanupService.clearDeletedAvatars();
    }
  }

  @OnWorkerEvent('active')
  onActive(job: CleanupJob): void {
    this.logger.log(`Started ${job.name} #${job.id}`);
  }

  @OnWorkerEvent('completed')
  onCompleted(job: CleanupJob): void {
    this.logger.log(`Completed ${job.name} #${job.id}`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: CleanupJob | undefined, err: Error): void {
    if (!job) {
      this.logger.error('Cleanup job is unavailable');
      return;
    }
    this.logger.error(
      `Failed ${job.name} #${job.id} (attempt ${job.attemptsMade}): ${err.message}`,
    );
  }
}

import type { Job, Queue } from 'bullmq';

export type RemovedAvatarsResponse = {
  deletedLength: number;
};

export type CleanupJobData = {
  requestId: string;
};

export type CleanupJob = Job<CleanupJobData, void, 'cleanup'>;
export type CleanupQueue = Queue<CleanupJob>;

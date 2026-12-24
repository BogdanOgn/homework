import type { Job, Queue } from 'bullmq';

export type RemovedAvatarsResponse = {
  deletedLength: number;
};

export type CleanupJob = Job<Record<string, never>, void, 'cleanup'>;
export type CleanupQueue = Queue<CleanupJob>;

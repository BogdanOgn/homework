import { ITransferNotification } from '@app/common';
import { OutboxStatus } from '@generated/prisma/enums.js';

export interface IOutboxEvent {
  id: string;
  topic: string;
  payload: ITransferNotification;
  status: OutboxStatus;
  attempts: number;
  nextAttemptAt: Date;
  createdAt: Date;
  publishedAt: Date | null;
}

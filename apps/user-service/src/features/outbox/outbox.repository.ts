import { PrismaService } from '@features/prisma/prisma.service.js';
import type { Outbox, Prisma } from '@generated/prisma/client.js';
import { OutboxStatus } from '@generated/prisma/enums.js';
import { Injectable } from '@nestjs/common';
import {
  OUTBOX_BATCH_SIZE,
  OUTBOX_LEASE_MS,
} from './constants/outbox.constants.js';
import type { OutboxClaim } from './types/outbox.types.js';

@Injectable()
export class OutboxRepository {
  constructor(private readonly prismaService: PrismaService) {}

  private availableAt(now: Date): Prisma.OutboxWhereInput {
    return {
      OR: [
        { status: OutboxStatus.PENDING, nextAttemptAt: { lte: now } },
        { status: OutboxStatus.PROCESSING, processingUntil: { lte: now } },
      ],
    };
  }

  async findAvailable(): Promise<Outbox[]> {
    return this.prismaService.outbox.findMany({
      where: this.availableAt(new Date()),
      take: OUTBOX_BATCH_SIZE,
      orderBy: [{ nextAttemptAt: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async findNextPendingAt(): Promise<Date | undefined> {
    const event = await this.prismaService.outbox.findFirst({
      where: { status: OutboxStatus.PENDING },
      orderBy: { nextAttemptAt: 'asc' },
      select: { nextAttemptAt: true },
    });
    return event?.nextAttemptAt;
  }

  async claim(id: string, attempts: number): Promise<OutboxClaim | null> {
    const now = new Date();
    const processingUntil = new Date(now.getTime() + OUTBOX_LEASE_MS);
    const { count } = await this.prismaService.outbox.updateMany({
      where: { id, attempts, ...this.availableAt(now) },
      data: { status: OutboxStatus.PROCESSING, processingUntil },
    });
    return count === 1 ? { id, processingUntil } : null;
  }

  async markAsPublished(claim: OutboxClaim): Promise<void> {
    await this.prismaService.outbox.updateMany({
      where: { ...claim, status: OutboxStatus.PROCESSING },
      data: {
        status: OutboxStatus.PUBLISHED,
        processingUntil: null,
        publishedAt: new Date(),
      },
    });
  }

  async recordFailure(
    claim: OutboxClaim,
    status: typeof OutboxStatus.PENDING | typeof OutboxStatus.FAILED,
    nextAttemptAt: Date,
  ): Promise<void> {
    await this.prismaService.outbox.updateMany({
      where: { ...claim, status: OutboxStatus.PROCESSING },
      data: {
        status,
        processingUntil: null,
        attempts: { increment: 1 },
        nextAttemptAt,
      },
    });
  }
}

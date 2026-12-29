import { PrismaService } from '@features/prisma/prisma.service.js';
import { Outbox } from '@generated/prisma/client.js';
import { OutboxStatus } from '@generated/prisma/enums.js';
import { Injectable } from '@nestjs/common';

@Injectable()
export class OutboxRepository {
  constructor(private readonly prismaService: PrismaService) {}

  async findPending(): Promise<Outbox[]> {
    const pendingEvents = await this.prismaService.outbox.findMany({
      where: {
        status: OutboxStatus.PENDING,
        nextAttemptAt: {
          lte: new Date(),
        },
      },
      take: 10,
      orderBy: [{ nextAttemptAt: 'asc' }, { createdAt: 'asc' }],
    });

    return pendingEvents;
  }

  async markAsProcessing(id: string, attempts: number): Promise<boolean> {
    const { count } = await this.prismaService.outbox.updateMany({
      where: {
        id,
        attempts,
        status: OutboxStatus.PENDING,
        nextAttemptAt: { lte: new Date() },
      },
      data: { status: OutboxStatus.PROCESSING },
    });
    return count === 1;
  }

  async markAsPublished(id: string): Promise<void> {
    await this.prismaService.outbox.updateMany({
      where: { id, status: OutboxStatus.PROCESSING },
      data: {
        status: OutboxStatus.PUBLISHED,
        publishedAt: new Date(),
      },
    });
  }

  async recordFailure(
    id: string,
    status: typeof OutboxStatus.PENDING | typeof OutboxStatus.FAILED,
    nextAttemptAt: Date,
  ): Promise<void> {
    await this.prismaService.outbox.updateMany({
      where: {
        id,
        status: OutboxStatus.PROCESSING,
      },
      data: {
        status,
        attempts: { increment: 1 },
        nextAttemptAt,
      },
    });
  }
}

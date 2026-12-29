import { Inject, Injectable, Logger } from '@nestjs/common';
import { OutboxRepository } from './outbox.repository.js';
import { Interval } from '@nestjs/schedule';
import { ClientKafka } from '@nestjs/microservices';
import { NOTIFICATION_SERVICE } from '@app/common';
import { Outbox, OutboxStatus } from '@generated/prisma/client.js';
import { lastValueFrom } from 'rxjs';
import {
  OUTBOX_MAX_ATTEMPTS,
  OUTBOX_RETRY_DELAY_MS,
} from './constants/outbox.constants.js';

@Injectable()
export class OutboxService {
  private readonly logger = new Logger(OutboxService.name);

  constructor(
    @Inject(NOTIFICATION_SERVICE)
    private readonly notificationClient: ClientKafka,
    private readonly outboxRepository: OutboxRepository,
  ) {}

  @Interval(1000)
  async processPendingEvents(): Promise<void> {
    const events = await this.outboxRepository.findPending();
    for (const event of events) {
      await this.processEvent(event);
    }
  }

  private async processEvent(event: Outbox): Promise<void> {
    const { id, payload, topic, attempts } = event;
    const claimed = await this.outboxRepository.markAsProcessing(id, attempts);

    if (!claimed) return;

    try {
      await lastValueFrom(this.notificationClient.emit(topic, payload));
    } catch (error: unknown) {
      this.logger.error({ eventId: id, error }, 'Kafka publish failed');
      const nextAttempts = attempts + 1;
      const isFailed = nextAttempts >= OUTBOX_MAX_ATTEMPTS;
      const delay = OUTBOX_RETRY_DELAY_MS * 2 ** attempts;
      const nextAttemptAt = new Date(Date.now() + delay);
      await this.outboxRepository.recordFailure(
        id,
        isFailed ? OutboxStatus.FAILED : OutboxStatus.PENDING,
        nextAttemptAt,
      );
      return;
    }
    await this.outboxRepository.markAsPublished(id);
  }
}

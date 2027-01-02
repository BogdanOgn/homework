import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { OutboxRepository } from './outbox.repository.js';
import { Interval } from '@nestjs/schedule';
import { ClientKafka } from '@nestjs/microservices';
import { NOTIFICATION_SERVICE } from '@app/common';
import { Outbox, OutboxStatus } from '@generated/prisma/client.js';
import { lastValueFrom } from 'rxjs';
import {
  OUTBOX_BATCH_SIZE,
  OUTBOX_FALLBACK_INTERVAL_MS,
  OUTBOX_MAX_ATTEMPTS,
  OUTBOX_RETRY_DELAY_MS,
} from './constants/outbox.constants.js';

@Injectable()
export class OutboxService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(OutboxService.name);
  private stopping = false;
  private running?: Promise<void>;
  private runAgain = false;
  private retryTimer?: NodeJS.Timeout;
  private checkRetries = true;

  constructor(
    @Inject(NOTIFICATION_SERVICE)
    private readonly notificationClient: ClientKafka,
    private readonly outboxRepository: OutboxRepository,
  ) {}

  onApplicationBootstrap(): void {
    this.notify();
  }

  @Interval(OUTBOX_FALLBACK_INTERVAL_MS)
  notify(): void {
    if (this.stopping) return;
    if (this.running) {
      this.runAgain = true;
      return;
    }

    this.runAgain = false;
    this.running = this.processBatch()
      .catch((error: unknown) => {
        this.logger.error({ error }, 'Outbox batch failed');
      })
      .finally(() => {
        this.running = undefined;
        if (this.runAgain) this.notify();
      });
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    clearTimeout(this.retryTimer);
    await this.running;
  }

  private async processBatch(): Promise<void> {
    const events = await this.outboxRepository.findAvailable();
    for (const event of events) {
      if (this.stopping) return;
      await this.processEvent(event);
    }

    if (events.length === OUTBOX_BATCH_SIZE) this.runAgain = true;
    if (this.checkRetries && !this.runAgain && !this.stopping) {
      await this.scheduleRetry();
    }
  }

  private async scheduleRetry(): Promise<void> {
    clearTimeout(this.retryTimer);
    const next = await this.outboxRepository.findNextPendingAt();
    this.checkRetries = false;
    if (!next || this.stopping) return;

    this.retryTimer = setTimeout(
      () => {
        this.checkRetries = true;
        this.notify();
      },
      Math.max(0, next.getTime() - Date.now()),
    );
  }

  private async processEvent(event: Outbox): Promise<void> {
    const { id, payload, topic, attempts } = event;
    const claim = await this.outboxRepository.claim(id, attempts);

    if (!claim) return;

    try {
      await lastValueFrom(this.notificationClient.emit(topic, payload));
    } catch (error: unknown) {
      this.logger.error({ eventId: id, error }, 'Kafka publish failed');
      const nextAttempts = attempts + 1;
      const isFailed = nextAttempts >= OUTBOX_MAX_ATTEMPTS;
      const delay = OUTBOX_RETRY_DELAY_MS * 2 ** attempts;
      const nextAttemptAt = new Date(Date.now() + delay);
      await this.outboxRepository.recordFailure(
        claim,
        isFailed ? OutboxStatus.FAILED : OutboxStatus.PENDING,
        nextAttemptAt,
      );
      if (!isFailed) this.checkRetries = true;
      return;
    }
    await this.outboxRepository.markAsPublished(claim);
  }
}

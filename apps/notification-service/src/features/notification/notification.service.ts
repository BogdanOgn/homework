import { Injectable, Logger } from '@nestjs/common';
import { setTimeout as delay } from 'node:timers/promises';
import {
  NOTIFICATION_BUSY,
  NOTIFICATION_RETRY_MS,
} from './constants/notification.constants.js';
import { NotificationGateway } from './notification.gateway.js';
import { KafkaContext } from '@nestjs/microservices';
import { ITransferNotification } from '@app/common';
import {
  type DeliveryClaim,
  NotificationRepository,
} from './notification.repository.js';

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly notificationRepository: NotificationRepository,
    private readonly notificationGateway: NotificationGateway,
  ) {}

  sendNotification(userId: string, payload: ITransferNotification): void {
    this.notificationGateway.sendNotification(userId, payload);
  }

  async handleTransactionNotification(
    dto: ITransferNotification,
    context: KafkaContext,
  ): Promise<void> {
    const { offset } = context.getMessage();
    const partition = context.getPartition();
    const topic = context.getTopic();
    const consumer = context.getConsumer();

    try {
      let claim = await this.notificationRepository.claimForDelivery(dto);
      while (claim === NOTIFICATION_BUSY) {
        await delay(NOTIFICATION_RETRY_MS);
        await context.getHeartbeat()();
        claim = await this.notificationRepository.claimForDelivery(dto);
      }
      if (claim) await this.deliver(dto, claim);

      await consumer.commitOffsets([
        { topic, partition, offset: (Number(offset) + 1).toString() },
      ]);
    } catch (error: unknown) {
      this.logger.error(
        { eventId: dto.eventId, topic, partition, offset },
        '[Kafka] Failed to process transfer notification',
      );
      throw error;
    }
  }

  private async deliver(
    dto: ITransferNotification,
    claim: DeliveryClaim,
  ): Promise<void> {
    try {
      if (!claim.recipientEmittedAt) {
        this.notificationGateway.sendNotification(dto.toUserId, dto);
        await this.notificationRepository.markRecipientEmitted(claim);
      }
      this.notificationGateway.sendNotification(dto.fromUserId, dto);
      await this.notificationRepository.markAsEmitted(claim);
    } catch (error: unknown) {
      await this.notificationRepository.release(claim);
      throw error;
    }
  }
}

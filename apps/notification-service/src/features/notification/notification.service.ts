import { Injectable, Logger } from '@nestjs/common';
import { NotificationGateway } from './notification.gateway.js';
import { KafkaContext } from '@nestjs/microservices';
import { ITransferNotification } from '@app/common';
import { InjectModel } from '@nestjs/mongoose';
import { NotificationDocument } from './schemas/notification.schema.js';
import { Model } from 'mongoose';
import { Notification } from './schemas/notification.schema.js';

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    @InjectModel(Notification.name)
    private notificationModel: Model<NotificationDocument>,
    private readonly notificationGateway: NotificationGateway,
  ) {}

  async handleTransactionNotification(
    dto: ITransferNotification,
    context: KafkaContext,
  ) {
    const { eventId, fromUserId, toUserId, amount, occurredAt } = dto;

    const { offset } = context.getMessage();
    const partition = context.getPartition();
    const topic = context.getTopic();
    const consumer = context.getConsumer();

    try {
      const createNotificationHistory = new this.notificationModel({
        eventId,
        fromUserId,
        toUserId,
        amount,
        occurredAt,
      });
      await createNotificationHistory.save();

      this.notificationGateway.sendNotification(dto.toUserId, dto);
      this.notificationGateway.sendNotification(dto.fromUserId, dto);

      await consumer.commitOffsets([
        { topic, partition, offset: (Number(offset) + 1).toString() },
      ]);
    } catch (error: unknown) {
      this.logger.error(
        { eventId: dto.eventId, topic, partition, offset },
        '[Kafka] Failed proccess',
      );
      throw error;
    }
  }
}

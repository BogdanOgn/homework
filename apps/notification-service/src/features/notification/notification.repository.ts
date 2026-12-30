import { ITransferNotification } from '@app/common';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  Notification,
  type NotificationDocument,
} from './schemas/notification.schema.js';

@Injectable()
export class NotificationRepository {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<Notification>,
  ) {}

  async findOrCreate(
    dto: ITransferNotification,
  ): Promise<NotificationDocument> {
    const { eventId, fromUserId, toUserId, amount, occurredAt } = dto;
    return await this.notificationModel.findOneAndUpdate(
      { eventId },
      { $setOnInsert: { eventId, fromUserId, toUserId, amount, occurredAt } },
      { upsert: true, returnDocument: 'after' },
    );
  }

  async markAsEmitted(eventId: string): Promise<void> {
    await this.notificationModel.updateOne(
      { eventId },
      { $set: { emittedAt: new Date() } },
    );
  }
}

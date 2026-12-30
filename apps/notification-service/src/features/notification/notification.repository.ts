import { ITransferNotification } from '@app/common';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Notification } from './schemas/notification.schema.js';
import {
  NOTIFICATION_BUSY,
  NOTIFICATION_LEASE_LOST,
  NOTIFICATION_LEASE_MS,
} from './constants/notification.constants.js';

export interface DeliveryClaim {
  eventId: string;
  processingUntil: Date;
  recipientEmittedAt: Date | null;
}

@Injectable()
export class NotificationRepository {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<Notification>,
  ) {}

  async claimForDelivery(
    dto: ITransferNotification,
  ): Promise<DeliveryClaim | typeof NOTIFICATION_BUSY | null> {
    const { eventId, fromUserId, toUserId, amount, occurredAt } = dto;
    const notification = await this.notificationModel.findOneAndUpdate(
      { eventId },
      { $setOnInsert: { eventId, fromUserId, toUserId, amount, occurredAt } },
      { upsert: true, returnDocument: 'after' },
    );
    if (notification.emittedAt) return null;

    const now = new Date();
    if (notification.processingUntil && notification.processingUntil > now) {
      return NOTIFICATION_BUSY;
    }
    const processingUntil = new Date(now.getTime() + NOTIFICATION_LEASE_MS);
    const claimed = await this.notificationModel.findOneAndUpdate(
      {
        eventId,
        emittedAt: null,
        $or: [{ processingUntil: null }, { processingUntil: { $lte: now } }],
      },
      { $set: { processingUntil } },
      { returnDocument: 'after' },
    );
    if (!claimed) return NOTIFICATION_BUSY;
    return {
      eventId,
      processingUntil,
      recipientEmittedAt: claimed.recipientEmittedAt,
    };
  }

  async markRecipientEmitted(claim: DeliveryClaim): Promise<void> {
    await this.updateClaim(claim, { recipientEmittedAt: new Date() });
  }

  async markAsEmitted(claim: DeliveryClaim): Promise<void> {
    await this.updateClaim(claim, {
      emittedAt: new Date(),
      processingUntil: null,
    });
  }

  async release(claim: DeliveryClaim): Promise<void> {
    await this.updateClaim(claim, { processingUntil: null });
  }

  private async updateClaim(
    { eventId, processingUntil }: DeliveryClaim,
    fields: Partial<
      Pick<Notification, 'recipientEmittedAt' | 'emittedAt' | 'processingUntil'>
    >,
  ): Promise<void> {
    const result = await this.notificationModel.updateOne(
      { eventId, processingUntil },
      { $set: fields },
    );
    if (!result.matchedCount) throw new Error(NOTIFICATION_LEASE_LOST);
  }
}

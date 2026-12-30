import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema()
export class Notification {
  @Prop({ required: true, unique: true })
  eventId!: string;

  @Prop()
  fromUserId!: string;

  @Prop()
  toUserId!: string;

  @Prop()
  amount!: string;

  @Prop()
  occurredAt!: Date;

  @Prop({ type: Date, default: null })
  processingUntil!: Date | null;

  @Prop({ type: Date, default: null })
  recipientEmittedAt!: Date | null;

  @Prop({ type: Date, default: null })
  emittedAt!: Date | null;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);

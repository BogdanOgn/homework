import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type NotificationDocument = HydratedDocument<Notification>;

@Schema()
export class Notification {
  @Prop()
  eventId!: string;

  @Prop()
  fromUserId!: string;

  @Prop()
  toUserId!: string;

  @Prop()
  amount!: string;

  @Prop()
  occurredAt!: Date;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);

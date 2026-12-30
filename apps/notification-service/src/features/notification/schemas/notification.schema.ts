import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type NotificationDocument = HydratedDocument<Notification>;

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
  emittedAt!: Date | null;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);

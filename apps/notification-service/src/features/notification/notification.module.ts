import { Module } from '@nestjs/common';
import { NotificationGateway } from './notification.gateway.js';
import { AccessTokenModule, JwtStrategy } from '@app/common';
import { NotificationController } from './notification.controller.js';
import { PassportModule } from '@nestjs/passport';
import { NotificationService } from './notification.service.js';
import { MongooseModule } from '@nestjs/mongoose';
import {
  Notification,
  NotificationSchema,
} from './schemas/notification.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Notification.name,
        schema: NotificationSchema,
      },
    ]),
    AccessTokenModule,
    PassportModule,
  ],
  controllers: [NotificationController],
  providers: [NotificationGateway, JwtStrategy, NotificationService],
})
export class NotificationModule {}

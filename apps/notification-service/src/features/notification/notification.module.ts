import { Module } from '@nestjs/common';
import { NotificationGateway } from './notification.gateway.js';
import { AccessTokenModule, JwtStrategy } from '@app/common';
import { NotificationController } from './notification.controller.js';
import { NotificationService } from './notification.service.js';
import { MongooseModule } from '@nestjs/mongoose';
import {
  Notification,
  NotificationSchema,
} from './schemas/notification.schema.js';
import { makeGaugeProvider } from '@willsoto/nestjs-prometheus';
import { NOTIFICATION_WS_CONNECTIONS } from '../../common/constants/notification-metrics.constant.js';
import { NotificationRepository } from './notification.repository.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Notification.name,
        schema: NotificationSchema,
        waitForModelInit: true,
      },
    ]),
    AccessTokenModule,
  ],
  controllers: [NotificationController],
  providers: [
    JwtStrategy,
    NotificationGateway,
    NotificationService,
    NotificationRepository,
    makeGaugeProvider({
      name: NOTIFICATION_WS_CONNECTIONS,
      help: 'Current number of connected notification sockets',
    }),
  ],
})
export class NotificationModule {}

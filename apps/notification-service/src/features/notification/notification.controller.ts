import { Body, Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  Ctx,
  EventPattern,
  KafkaContext,
  Payload,
} from '@nestjs/microservices';
import { BALANCE_CREATED_TOPIC, type ITransferNotification } from '@app/common';
import { NotificationService } from './notification.service.js';
import { ApiSendNotification } from './decorators/api-notification.decorator.js';
import { SendNotificationDto } from './dto/send-notification.dto.js';
import { randomUUID } from 'node:crypto';

@ApiTags('Notification')
@Controller('notification')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @ApiSendNotification()
  sendNotification(@Body() dto: SendNotificationDto): void {
    const { toUserId } = dto;

    const notification = {
      ...dto,
      eventId: randomUUID(),
      occurredAt: new Date().toISOString(),
    };

    this.notificationService.sendNotification(toUserId, notification);
  }

  @EventPattern(BALANCE_CREATED_TOPIC)
  async handleTransactionNotification(
    @Payload() dto: ITransferNotification,
    @Ctx() context: KafkaContext,
  ): Promise<void> {
    await this.notificationService.handleTransactionNotification(dto, context);
  }
}

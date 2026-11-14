import { Body, Controller, Logger } from '@nestjs/common';
import { ApiSendNotification } from './decorators/api-notification.decorator.js';
import { ApiTags } from '@nestjs/swagger';
import { NotificationGateway } from './notification.gateway.js';
import { SendNotificationDto } from './dto/send-notification.dto.js';
import { randomUUID } from 'crypto';
import {
  Ctx,
  EventPattern,
  KafkaContext,
  Payload,
} from '@nestjs/microservices';
import { BALANCE_CREATED_TOPIC, type ITransferNotification } from '@app/common';
import { NotificationService } from './notification.service.js';

@ApiTags('Notification')
@Controller('notification')
export class NotificationController {
  private readonly logger = new Logger(NotificationController.name);

  constructor(
    private readonly notificationGateway: NotificationGateway,
    private readonly notificationService: NotificationService,
  ) {}

  @ApiSendNotification()
  sendNotification(@Body() dto: SendNotificationDto): void {
    const { toUserId } = dto;

    const notification = {
      ...dto,
      eventId: randomUUID(),
      occurredAt: new Date().toISOString(),
    };

    this.notificationGateway.sendNotification(toUserId, notification);
  }

  @EventPattern(BALANCE_CREATED_TOPIC)
  async handleTransactionNotification(
    @Payload() dto: ITransferNotification,
    @Ctx() context: KafkaContext,
  ): Promise<void> {
    await this.notificationService.handleTransactionNotification(dto, context);
  }
}

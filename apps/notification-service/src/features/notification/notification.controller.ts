import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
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
  constructor(private readonly notificationService: NotificationService) {}

  @EventPattern(BALANCE_CREATED_TOPIC)
  async handleTransactionNotification(
    @Payload() dto: ITransferNotification,
    @Ctx() context: KafkaContext,
  ): Promise<void> {
    await this.notificationService.handleTransactionNotification(dto, context);
  }
}

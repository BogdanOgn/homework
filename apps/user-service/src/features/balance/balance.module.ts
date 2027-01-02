import { Module } from '@nestjs/common';
import { BalanceController } from './balance.controller.js';
import { BalanceService } from './balance.service.js';
import { BalanceRepository } from './balance.repository.js';
import { UserModule } from '@features/user/user.module.js';
import { OutboxModule } from '@features/outbox/outbox.module.js';

@Module({
  imports: [UserModule, OutboxModule],
  controllers: [BalanceController],
  providers: [BalanceService, BalanceRepository],
  exports: [BalanceService],
})
export class BalanceModule {}

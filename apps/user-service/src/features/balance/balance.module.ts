import { Module } from '@nestjs/common';
import { BalanceController } from './balance.controller.js';
import { BalanceService } from './balance.service.js';
import { BalanceRepository } from './balance.repository.js';
import { UserModule } from '@features/user/user.module.js';

import { ClientsModule, Transport } from '@nestjs/microservices';
import type { ConfigType } from '@nestjs/config';
import { kafkaConfig, NOTIFICATION_SERVICE } from '@app/common';

@Module({
  imports: [
    UserModule,
    ClientsModule.registerAsync([
      {
        name: NOTIFICATION_SERVICE,
        inject: [kafkaConfig.KEY],
        useFactory: ({ brokers }: ConfigType<typeof kafkaConfig>) => ({
          transport: Transport.KAFKA,
          options: {
            client: { clientId: 'user-service', brokers },
            producerOnlyMode: true,
            producer: { idempotent: true },
            send: { acks: -1 },
          },
        }),
      },
    ]),
  ],
  controllers: [BalanceController],
  providers: [BalanceService, BalanceRepository],
  exports: [BalanceService],
})
export class BalanceModule {}

import { Module } from '@nestjs/common';

import { ClientsModule, Transport } from '@nestjs/microservices';
import type { ConfigType } from '@nestjs/config';
import { kafkaConfig, NOTIFICATION_SERVICE } from '@app/common';
import { OutboxRepository } from './outbox.repository.js';
import { OutboxService } from './outbox.service.js';

@Module({
  imports: [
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
  providers: [OutboxService, OutboxRepository],
})
export class OutboxModule {}

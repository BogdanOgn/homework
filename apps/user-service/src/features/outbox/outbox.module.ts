import { Module } from '@nestjs/common';

import { ClientsModule, type KafkaOptions } from '@nestjs/microservices';
import type { ConfigType } from '@nestjs/config';
import { kafkaConfig, NOTIFICATION_SERVICE } from '@app/common';
import { OutboxKafkaClient } from './outbox-kafka.client.js';
import { OutboxRepository } from './outbox.repository.js';
import { OutboxService } from './outbox.service.js';

@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: NOTIFICATION_SERVICE,
        inject: [kafkaConfig.KEY],
        useFactory: ({ brokers }: ConfigType<typeof kafkaConfig>) => ({
          customClass: OutboxKafkaClient,
          options: {
            client: { clientId: 'user-service', brokers },
            producerOnlyMode: true,
            producer: { idempotent: true },
            send: { acks: -1 },
          } satisfies KafkaOptions['options'],
        }),
      },
    ]),
  ],
  providers: [OutboxService, OutboxRepository],
  exports: [OutboxService],
})
export class OutboxModule {}

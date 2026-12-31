import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { type KafkaOptions, Transport } from '@nestjs/microservices';
import {
  type HealthCheckResult,
  HealthCheckService,
  type HealthIndicatorResult,
  MicroserviceHealthIndicator,
} from '@nestjs/terminus';
import { logLevel } from 'kafkajs';
import { kafkaConfig } from '../configs/kafka.config.js';
import { DatabaseHealthRepository } from './database-health.repository.js';
import { HEALTH_CHECK_TIMEOUT_MS } from '@app/common';

@Injectable()
export class HealthService {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: DatabaseHealthRepository,
    private readonly microservice: MicroserviceHealthIndicator,
    @Inject(kafkaConfig.KEY)
    private readonly kafka: ConfigType<typeof kafkaConfig>,
  ) {}

  ready(): Promise<HealthCheckResult> {
    return this.health.check([
      () => this.database.ping(),
      () => this.pingKafka(),
    ]);
  }

  private pingKafka(): Promise<HealthIndicatorResult> {
    return this.microservice
      .pingCheck<KafkaOptions>('kafka', {
        transport: Transport.KAFKA,
        options: {
          client: {
            brokers: this.kafka.brokers,
            clientId: 'health-check',
            connectionTimeout: HEALTH_CHECK_TIMEOUT_MS,
            requestTimeout: HEALTH_CHECK_TIMEOUT_MS,
            retry: { retries: 0 },
            logLevel: logLevel.NOTHING,
          },
        },
      })
      .withTimeout(HEALTH_CHECK_TIMEOUT_MS);
  }
}

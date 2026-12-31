import {
  type DatabaseHealthRepository,
  HEALTH_CHECK_TIMEOUT_MS,
} from '@app/common';
import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import {
  type HealthIndicatorResult,
  MongooseHealthIndicator,
} from '@nestjs/terminus';
import type { Connection } from 'mongoose';

@Injectable()
export class HealthRepository implements DatabaseHealthRepository {
  constructor(
    @InjectConnection()
    private readonly connection: Connection,
    private readonly indicator: MongooseHealthIndicator,
  ) {}

  ping(): Promise<HealthIndicatorResult> {
    return this.indicator
      .pingCheck('mongodb', { connection: this.connection })
      .withTimeout(HEALTH_CHECK_TIMEOUT_MS);
  }
}

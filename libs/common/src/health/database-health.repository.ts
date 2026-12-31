import type { HealthIndicatorResult } from '@nestjs/terminus';

export abstract class DatabaseHealthRepository {
  abstract ping(): Promise<HealthIndicatorResult>;
}

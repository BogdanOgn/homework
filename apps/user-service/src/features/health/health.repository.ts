import {
  type DatabaseHealthRepository,
  HEALTH_CHECK_TIMEOUT_MS,
} from '@app/common';
import { Injectable } from '@nestjs/common';
import {
  type HealthIndicatorResult,
  PrismaHealthIndicator,
} from '@nestjs/terminus';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class HealthRepository implements DatabaseHealthRepository {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly indicator: PrismaHealthIndicator,
  ) {}

  ping(): Promise<HealthIndicatorResult> {
    return this.indicator
      .pingCheck('postgres', this.prismaService)
      .withTimeout(HEALTH_CHECK_TIMEOUT_MS);
  }
}

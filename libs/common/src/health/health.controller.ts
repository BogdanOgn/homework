import { Controller, Get, Header } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { HealthCheck, type HealthCheckResult } from '@nestjs/terminus';
import { SkipThrottle } from '@nestjs/throttler';
import { HealthService } from './health.service.js';
import { HEALTH_OK } from '@app/common';

@ApiTags('Health')
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('live')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'Process is running',
    schema: { example: HEALTH_OK },
  })
  live(): typeof HEALTH_OK {
    return HEALTH_OK;
  }

  @Get('ready')
  @ApiServiceUnavailableResponse({
    schema: {
      example: {
        statusCode: 503,
        message: 'Service Unavailable Exception',
        timeStamp: '2026-01-01T00:00:00.000Z',
        path: '/health/ready',
      },
    },
  })
  @HealthCheck()
  ready(): Promise<HealthCheckResult> {
    return this.healthService.ready();
  }
}

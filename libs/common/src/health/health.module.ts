import { type DynamicModule, Module, type Type } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { DatabaseHealthRepository } from './database-health.repository.js';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

@Module({
  imports: [TerminusModule],
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {
  static register(repository: Type<DatabaseHealthRepository>): DynamicModule {
    return {
      module: HealthModule,
      providers: [{ provide: DatabaseHealthRepository, useClass: repository }],
    };
  }
}

import {
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  OnApplicationShutdown,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@generated/prisma/client.js';
import { type ConfigType } from '@nestjs/config';
import { postgresConfig } from '@config/database.config.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnApplicationShutdown
{
  private readonly logger = new Logger(PrismaService.name);

  constructor(
    @Inject(postgresConfig.KEY) config: ConfigType<typeof postgresConfig>,
  ) {
    const adapter = new PrismaPg({
      connectionString: config.url,
    });
    super({ adapter });
  }

  async onModuleInit(): Promise<void> {
    this.logger.log('✅ Prisma was started');
    await this.$connect();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
    this.logger.log('⭕️ Prisma was stopped');
  }
}

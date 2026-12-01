import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@generated/prisma/client.js';
import { type ConfigType } from '@nestjs/config';
import { databaseConfig } from '@configs/database.config.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor(
    @Inject(databaseConfig.KEY) config: ConfigType<typeof databaseConfig>,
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

  async onModuleDestroy(): Promise<void> {
    this.logger.log('⭕️ Prisma was stopped');
    await this.$disconnect();
  }
}

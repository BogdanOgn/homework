import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigType } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from './features/prisma/prisma.module.js';
import { BalanceModule } from './features/balance/balance.module.js';
import { AvatarModule } from './features/avatar/avatar.module.js';
import { withParserErrors } from '@common/middleware/body-parser.middleware.js';
import { UserModule } from './features/user/user.module.js';
import { TokenModule } from './features/token/token.module.js';
import { ImagesModule } from './features/images/images.module.js';
import { AuthModule } from './auth/auth.module.js';
import { FilesModule } from './providers/files/files.module.js';
import { CacheModule } from '@nestjs/cache-manager';
import KeyvRedis from '@keyv/redis';
import { Keyv } from 'keyv';
import { AvatarCleanupModule } from './features/avatar-cleanup/avatar-cleanup.module.js';
import { json, urlencoded } from 'express';
import {
  accessTokenConfig,
  AppLoggerModule,
  ClsAppModule,
  HealthModule,
  ShutdownService,
  kafkaConfig,
  PrometheusAppModule,
} from '@app/common';
import { appConfig } from './configs/app.config.js';
import { envConfig } from './configs/env.schema.js';
import { JWTConfig } from './configs/jwt.config.js';
import { postgresConfig } from './configs/database.config.js';
import { S3Config } from './configs/s3.config.js';
import { avatarCleanupConfig } from './configs/avatar-cleanup.config.js';
import { redisConfig } from './configs/redis.config.js';
import { OutboxModule } from '@features/outbox/outbox.module.js';
import { HealthRepository } from './features/health/health.repository.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (env: Record<string, unknown>) => envConfig.parse(env),
      load: [
        appConfig,
        postgresConfig,
        redisConfig,
        JWTConfig,
        accessTokenConfig,
        kafkaConfig,
        S3Config,
        avatarCleanupConfig,
      ],
    }),
    CacheModule.registerAsync({
      isGlobal: true,
      inject: [redisConfig.KEY],
      useFactory: ({
        host,
        port,
        password,
      }: ConfigType<typeof redisConfig>) => ({
        stores: [
          new Keyv({
            store: new KeyvRedis({
              url: `redis://${host}:${port}`,
              password,
            }),
          }),
        ],
        ttl: 30000,
      }),
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 10,
      },
    ]),
    ScheduleModule.forRoot(),
    BullModule.forRootAsync({
      inject: [redisConfig.KEY],
      useFactory: (connection: ConfigType<typeof redisConfig>) => ({
        connection,
      }),
    }),
    ClsAppModule,
    PrometheusAppModule,
    AppLoggerModule.forRoot('user-service'),
    PrismaModule,
    HealthModule.register(HealthRepository),
    UserModule,
    AvatarModule,
    BalanceModule,
    AuthModule,
    TokenModule,
    FilesModule,
    ImagesModule,
    AvatarCleanupModule,
    OutboxModule,
  ],
  controllers: [],
  providers: [
    ShutdownService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(
        withParserErrors(json()),
        withParserErrors(urlencoded({ extended: true })),
      )
      .forRoutes('{*path}');
  }
}

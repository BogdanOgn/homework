import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigType } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bullmq';
import { LoggerModule } from 'nestjs-pino';
import { ClsModule, ClsService } from 'nestjs-cls';
import { PrismaModule } from './features/prisma/prisma.module.js';
import { UserModule } from './features/user/user.module.js';
import { TokenModule } from './features/token/token.module.js';
import { ImagesModule } from './features/images/images.module.js';
import { AuthModule } from './auth/auth.module.js';
import { FilesModule } from './providers/files/files.module.js';
import { CacheModule } from '@nestjs/cache-manager';
import KeyvRedis from '@keyv/redis';
import { Keyv } from 'keyv';
import { AvatarCleanupModule } from './features/avatar-cleanup/avatar-cleanup.module.js';
import { randomUUID } from 'crypto';
import { urlencoded, type Request, type Response } from 'express';
import { jsonBodyParser } from '@common/middleware/json-body-parser.middleware.js';
import { SerializedRequest, SerializedResponse } from 'pino-std-serializers';
import { envConfig } from './config/env.schema.js';
import { appConfig } from './config/app.config.js';
import { databaseConfig } from './config/database.config.js';
import { redisConfig } from './config/redis.config.js';
import { JWTConfig } from './config/jwt.config.js';
import { S3Config } from './config/s3.config.js';
import { avatarCleanupConfig } from './config/avatar-cleanup.config.js';
import { BalanceModule } from '@features/balance/balance.module.js';
import { AvatarModule } from '@features/avatar/avatar.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (env: Record<string, unknown>) => envConfig.parse(env),
      load: [
        appConfig,
        databaseConfig,
        redisConfig,
        JWTConfig,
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
              url: `redis://${host || 'localhost'}:${port || 6379}`,
              password: password,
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
    ClsModule.forRoot({
      global: true,
      middleware: {
        mount: true,
        generateId: true,
        idGenerator: (req: Request): string =>
          (req.headers['x-request-id'] ?? randomUUID()) as string,
        setup: (cls, req: Request, res: Response): void => {
          res.set('x-request-id', cls.getId());
        },
      },
    }),
    LoggerModule.forRootAsync({
      inject: [ClsService],
      useFactory: (clsService: ClsService) => ({
        pinoHttp: {
          genReqId: () => clsService.getId(),
          quietReqLogger: true,
          transport: {
            target: 'pino-pretty',
          },
          serializers: {
            req: (req: SerializedRequest) => {
              return {
                id: req.id,
                method: req.method,
                path: req.url.split('?', 1)[0],
              };
            },
            res: (res: SerializedResponse) => ({ statusCode: res.statusCode }),
          },
        },
      }),
    }),
    PrismaModule,
    UserModule,
    BalanceModule,
    AvatarModule,
    AuthModule,
    TokenModule,
    FilesModule,
    ImagesModule,
    AvatarCleanupModule,
  ],
  controllers: [],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(jsonBodyParser, urlencoded({ extended: true }))
      .forRoutes('{*path}');
  }
}

import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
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
import { json, urlencoded, type Request, type Response } from 'express';
import { SerializedRequest, SerializedResponse } from 'pino-std-serializers';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    CacheModule.registerAsync({
      isGlobal: true,
      useFactory: () => ({
        stores: [
          new Keyv({
            store: new KeyvRedis({
              url: `redis://${process.env.REDIS_HOST || 'localhost'}:${process.env.REDIS_PORT || 6379}`,
              password: process.env.REDIS_PASSWORD,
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
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.getOrThrow<string>('REDIS_HOST'),
          port: configService.getOrThrow<string>('REDIS_PORT'),
          password: configService.getOrThrow<string>('REDIS_PASSWORD'),
        },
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
              const { cookie: _c, authorization: _a, ...headers } = req.headers;

              return {
                id: req.id,
                method: req.method,
                url: req.url,
                query: req.query,
                headers,
              };
            },
            res: (res: SerializedResponse) => {
              const { 'set-cookie': _, ...headers } = res.headers;

              return {
                statusCode: res.statusCode,
                headers,
              };
            },
          },
        },
      }),
    }),
    PrismaModule,
    UserModule,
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
    consumer.apply(json(), urlencoded({ extended: true })).forRoutes('{*path}');
  }
}

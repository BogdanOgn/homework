import { Module } from '@nestjs/common';
import { NotificationModule } from './features/notification/notification.module.js';
import { HealthRepository } from './features/health/health.repository.js';
import { ConfigModule, ConfigType } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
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
import { mongoConfig } from './configs/database.config.js';
import { envConfig } from './configs/env.schema.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (env: Record<string, unknown>) => envConfig.parse(env),
      load: [appConfig, mongoConfig, accessTokenConfig, kafkaConfig],
    }),
    MongooseModule.forRootAsync({
      inject: [mongoConfig.KEY],
      useFactory: ({
        uri,
        user,
        password,
      }: ConfigType<typeof mongoConfig>) => ({
        uri,
        user,
        pass: password,
        authSource: 'admin',
      }),
    }),
    ClsAppModule,
    AppLoggerModule.forRoot('notification-service'),
    PrometheusAppModule,
    HealthModule.register(HealthRepository),
    NotificationModule,
  ],
  providers: [ShutdownService],
})
export class NotificationServiceModule {}

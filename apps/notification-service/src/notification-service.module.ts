import { Module } from '@nestjs/common';
import { NotificationModule } from './features/notification/notification.module.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: 'mongodb://localhost:27017/notification_db',
        user: config.getOrThrow<string>('MONGO_USER'),
        pass: config.getOrThrow<string>('MONGO_PASSWORD'),
        authSource: 'admin',
      }),
    }),
    NotificationModule,
  ],
})
export class NotificationServiceModule {}

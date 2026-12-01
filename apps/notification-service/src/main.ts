import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { NotificationServiceModule } from './notification-service.module.js';
import { kafkaConfig, setupSwagger } from '@app/common';
import { ValidationPipe } from '@nestjs/common';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from './configs/app.config.js';

async function bootstrap() {
  const app = await NestFactory.create(NotificationServiceModule);
  const { brokers } = app.get<ConfigType<typeof kafkaConfig>>(kafkaConfig.KEY);
  const { port } = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.KAFKA,
    options: {
      client: {
        clientId: 'notification-service',
        brokers,
      },
      consumer: { groupId: 'notification-consumer' },
      run: {
        autoCommit: false,
      },
    },
  });

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.enableShutdownHooks();
  setupSwagger(app, {
    appName: 'Notification Service',
    tags: [{ name: 'Notification', description: 'Notification operations' }],
  });
  await app.startAllMicroservices();
  await app.listen(port);
}
await bootstrap();

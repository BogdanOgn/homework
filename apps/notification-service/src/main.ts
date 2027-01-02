import 'dotenv/config';
import type { Consumer, Kafka, Producer } from 'kafkajs';
import { NestFactory } from '@nestjs/core';
import { NotificationServiceModule } from './notification-service.module.js';
import {
  ShutdownService,
  HttpExceptionFilter,
  kafkaConfig,
  requestContext,
  setupSwagger,
} from '@app/common';
import { ValidationPipe } from '@nestjs/common';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from './configs/app.config.js';
import { Logger } from 'nestjs-pino';
import { ensureKafkaTopics } from './common/helpers/ensure-kafka-topics.helper.js';

async function bootstrap() {
  const app = await NestFactory.create(NotificationServiceModule, {
    bufferLogs: true,
  });
  const { brokers } = app.get<ConfigType<typeof kafkaConfig>>(kafkaConfig.KEY);
  const { port } = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);

  app.useLogger(app.get(Logger));
  const shutdown = app.get(ShutdownService);
  app.use(shutdown.middleware);
  app.use(requestContext);

  const kafka = app.connectMicroservice<MicroserviceOptions>({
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
  app.useGlobalFilters(new HttpExceptionFilter());

  app.enableShutdownHooks();
  setupSwagger(app, {
    appName: 'Notification Service',
    tags: [{ name: 'Notification', description: 'Notification operations' }],
  });

  await ensureKafkaTopics(brokers);
  await app.init();
  await app.startAllMicroservices();
  // Finish deliveries while Socket.IO and MongoDB are still available.
  const [, consumer] = kafka.unwrap<[Kafka, Consumer, Producer]>();
  shutdown.onDrain(() => consumer.stop());
  await app.listen(port);
}
await bootstrap();

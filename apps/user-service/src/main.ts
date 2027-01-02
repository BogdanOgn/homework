import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import cookieParser from 'cookie-parser';
import {
  HttpExceptionFilter,
  requestContext,
  setupSwagger,
  ShutdownService,
} from '@app/common';
import { appConfig } from './configs/app.config.js';
import { ConfigType } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    bodyParser: false,
  });
  const { port } = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);

  app.useLogger(app.get(Logger));
  app.use(app.get(ShutdownService).middleware);
  app.use(requestContext);
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  setupSwagger(app, {
    appName: 'User Service',
    tags: [
      { name: 'Auth', description: 'User auth operations' },
      { name: 'User', description: 'User operations' },
      { name: 'Avatar', description: 'Avatar operations' },
      { name: 'Balance', description: 'Balance transfers and history' },
      { name: 'AvatarCleanup', description: 'User avatar cleanup operations' },
    ],
  });
  app.enableShutdownHooks();

  await app.listen(port);
}
await bootstrap();

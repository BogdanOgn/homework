import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe } from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import cookieParser from 'cookie-parser';
import { getSwaggerConfig } from './config/swagger.config.js';
import { HttpExceptionFilter } from '@common/filters/http-exception.filter.js';
import { ConfigType } from '@nestjs/config';
import { appConfig } from './config/app.config.js';
import { ClsMiddleware } from 'nestjs-cls';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    bodyParser: false,
  });

  app.useLogger(app.get(Logger));
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  const config = getSwaggerConfig();
  const documentFactory = () => SwaggerModule.createDocument(app, config);

  app.use(
    new ClsMiddleware({
      generateId: true,
      idGenerator: (req: Request) =>
        req.get('x-request-id')?.trim() || randomUUID(),
      setup: (cls, _req, res: Response) => {
        res.set('x-request-id', cls.getId());
      },
    }).use,
  );

  SwaggerModule.setup('docs', app, documentFactory, {
    jsonDocumentUrl: '/swagger.json',
    yamlDocumentUrl: '/swagger.yaml',
  });

  app.enableShutdownHooks();

  const { port } = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);
  await app.listen(port);
}
await bootstrap();

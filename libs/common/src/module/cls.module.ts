import { Module } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ClsModule } from 'nestjs-cls';
import { type Request, type Response } from 'express';

@Module({
  imports: [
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
  ],
})
export class ClsAppModule {}

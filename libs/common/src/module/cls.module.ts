import { Module } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ClsMiddleware, ClsModule } from 'nestjs-cls';
import { type Request, type Response } from 'express';

@Module({
  imports: [ClsModule.forRoot({ global: true })],
})
export class ClsAppModule {}

export const requestContext = new ClsMiddleware({
  generateId: true,
  idGenerator: (req: Request): string =>
    req.get('x-request-id')?.trim() || randomUUID(),
  setup: (cls, _req: Request, res: Response): void => {
    res.set('x-request-id', cls.getId());
  },
}).use;

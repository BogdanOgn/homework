import type { Server } from 'node:http';
import {
  type ExecutionContext,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { AccessTokenGuard } from '@auth/guards/auth.guard.js';
import { RoleGuard } from '@auth/guards/roles.guard.js';
import type { RequestWithUser } from '@features/user/types/user.types.js';
import { Role } from '@generated/prisma/enums.js';
import { BalanceController } from './balance.controller.js';
import { BalanceService } from './balance.service.js';

describe('BalanceController', () => {
  let app: INestApplication<Server>;
  const user = { id: 'sender', role: Role.USER };
  const key = '6d2f8e4a-1b3c-4e5f-8a7b-9c0d1e2f3a4b';
  const recipientId = '0b7c1f52-3a4e-4d8b-9c61-2f5e8a9d4b17';
  const service = { balanceTransfer: vi.fn(), balanceTransferHistory: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [BalanceController],
      providers: [{ provide: BalanceService, useValue: service }],
    })
      .overrideGuard(AccessTokenGuard)
      .useValue({
        canActivate(ctx: ExecutionContext) {
          ctx.switchToHttp().getRequest<RequestWithUser>().user = user;
          return true;
        },
      })
      .overrideGuard(RoleGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterAll(async () => {
    await app.close();
  });

  const transfer = (balance: string | number) =>
    request(app.getHttpServer())
      .post('/user/balance/transfer')
      .set('idempotency-key', key)
      .send({ balance, recipientId });

  it('passes the signed-in sender and the idempotency key to the service', async () => {
    await transfer('1.20').expect(200);
    expect(service.balanceTransfer).toHaveBeenCalledWith(
      { balance: '1.20', recipientId },
      user.id,
      key,
    );
  });

  it.each([1.2, '0.00', '1.001', '1e40'])(
    'rejects invalid amount %s before the service',
    async (value) => {
      await transfer(value).expect(400);
      expect(service.balanceTransfer).not.toHaveBeenCalled();
    },
  );

  it('transforms pagination for the signed-in user’s history', async () => {
    await request(app.getHttpServer())
      .get('/user/balance/history?page=2')
      .expect(200);
    expect(service.balanceTransferHistory).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2 }),
      user.id,
    );
  });
});

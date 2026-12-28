import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type { Server } from 'node:http';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AccessTokenGuard } from '@auth/guards/auth.guard.js';
import { RoleGuard } from '@auth/guards/roles.guard.js';
import type { RequestWithUser } from '@features/user/types/user.types.js';
import { Role } from '@generated/prisma/enums.js';
import { AvatarController } from './avatar.controller.js';
import { AvatarService } from './avatar.service.js';

describe('POST /user/avatar', () => {
  let app: INestApplication<Server>;
  const avatarUpload = vi.fn().mockResolvedValue({ id: 'avatar' });
  const user = { id: 'owner', role: Role.USER };
  const tenMiB = 10 * 1024 * 1024;
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AvatarController],
      providers: [{ provide: AvatarService, useValue: { avatarUpload } }],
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
    await app.init();
  });

  beforeEach(() => {
    avatarUpload.mockClear();
  });
  afterAll(async () => {
    await app.close();
  });

  it.each([
    [tenMiB - 1, 201],
    [tenMiB, 201],
    [tenMiB + 1, 413],
  ])('handles a %i byte file with status %i', async (size, status) => {
    const buffer = Buffer.alloc(size);
    png.copy(buffer);
    await request(app.getHttpServer())
      .post('/user/avatar')
      .attach('file', buffer, 'avatar.png')
      .expect(status);
    if (status === 201) {
      expect(avatarUpload).toHaveBeenCalledWith(
        expect.objectContaining({ size }),
        user.id,
      );
    } else {
      expect(avatarUpload).not.toHaveBeenCalled();
    }
  });

  it('rejects a fake PNG before calling the service', async () => {
    await request(app.getHttpServer())
      .post('/user/avatar')
      .attach('file', Buffer.from('not an image'), 'avatar.png')
      .expect(400);
    expect(avatarUpload).not.toHaveBeenCalled();
  });
});

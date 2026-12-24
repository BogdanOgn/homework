import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { UserRepository } from './user.repository.js';

describe('UserRepository', () => {
  const user = { count: vi.fn(), findMany: vi.fn() };
  const avatar = { groupBy: vi.fn() };
  let repository: UserRepository;

  beforeEach(async () => {
    vi.resetAllMocks();
    user.count.mockResolvedValue(0);
    user.findMany.mockResolvedValue([]);
    avatar.groupBy.mockResolvedValue([]);
    const moduleRef = await Test.createTestingModule({
      providers: [
        UserRepository,
        { provide: PrismaService, useValue: { user, avatar } },
      ],
    }).compile();
    repository = moduleRef.get(UserRepository);
  });

  it.each(['findMany', 'findActiveUsers'] as const)(
    '%s omits private fields and deleted avatars',
    async (method) => {
      await repository[method]({});
      expect(user.findMany.mock.calls[0][0]).toMatchObject({
        omit: { password: true, role: true, balance: true, email: true },
        where: { deletedAt: null },
        include: { avatars: { where: { deletedAt: null } } },
      });
    },
  );
});

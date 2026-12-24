import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { avatarCleanupConfig } from '@configs/avatar-cleanup.config.js';
import { PrismaService } from '@features/prisma/prisma.service.js';
import { AvatarRepository } from './avatar.repository.js';

describe('AvatarRepository', () => {
  let repository: AvatarRepository;
  const avatar = {
    count: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  };
  const tx = { avatar, $queryRaw: vi.fn() };
  const prisma = {
    avatar,
    $transaction: (run: (client: typeof tx) => Promise<unknown>) => run(tx),
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AvatarRepository,
        { provide: PrismaService, useValue: prisma },
        {
          provide: avatarCleanupConfig.KEY,
          useValue: { avatarsDeletedTtl: 604800000, avatarsCleanupMs: 60000 },
        },
      ],
    }).compile();
    repository = moduleRef.get(AvatarRepository);
  });

  it('does not create an avatar when the locked user no longer exists', async () => {
    tx.$queryRaw.mockResolvedValue([]);
    await expect(repository.avatarUpload('owner', 'path')).resolves.toEqual({
      userNotFound: true,
    });
    expect(avatar.create).not.toHaveBeenCalled();
  });

  it('rechecks the active limit inside the transaction', async () => {
    tx.$queryRaw.mockResolvedValue([{ id: 'owner' }]);
    avatar.count.mockResolvedValue(5);
    await expect(repository.avatarUpload('owner', 'path')).resolves.toEqual({
      hasLimit: true,
    });
    expect(avatar.count).toHaveBeenCalledWith({
      where: { userId: 'owner', deletedAt: null },
    });
    expect(avatar.create).not.toHaveBeenCalled();
  });

  it('restricts soft delete to the signed-in owner', async () => {
    await repository.avatarSoftDelete('id', 'owner');
    expect(avatar.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: 'id', userId: 'owner', deletedAt: null },
    });
  });

  it('only clears deleted records claimed by the current cleanup batch', async () => {
    const cleanupStartedAt = new Date();
    await repository.clearAllDeletedAvatar(['id'], cleanupStartedAt);
    expect(avatar.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['id'] }, deletedAt: { not: null }, cleanupStartedAt },
    });
  });
});

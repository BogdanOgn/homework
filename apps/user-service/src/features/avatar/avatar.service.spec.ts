import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createCache } from 'cache-manager';
import { ImagesService } from '@features/images/images.service.js';
import { UserCacheService } from '@features/user/user-cache.service.js';
import { generateFileMock } from '@providers/files/__mocks__/generate-file-mock.js';
import { AvatarRepository } from './avatar.repository.js';
import { AvatarService } from './avatar.service.js';

const userId = 'owner';
const avatar = {
  id: 'id',
  userId,
  path: 'avatars/picture.png',
  createdAt: new Date(),
  deletedAt: null,
  cleanupStartedAt: null,
};
const file = generateFileMock(32);

describe('AvatarService', () => {
  let service: AvatarService;
  let cache: ReturnType<typeof createCache>;
  const images = { uploadImage: vi.fn(), removeImage: vi.fn() };
  const repository = {
    findAvatarsByUserId: vi.fn<AvatarRepository['findAvatarsByUserId']>(),
    avatarUpload: vi.fn<AvatarRepository['avatarUpload']>(),
    avatarSoftDelete: vi.fn<AvatarRepository['avatarSoftDelete']>(),
    findDeletedAvatarById: vi.fn<AvatarRepository['findDeletedAvatarById']>(),
    avatarRestore: vi.fn<AvatarRepository['avatarRestore']>(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    cache = createCache();
    images.uploadImage.mockResolvedValue({ path: avatar.path });
    repository.findAvatarsByUserId.mockResolvedValue([]);
    const moduleRef = await Test.createTestingModule({
      providers: [
        AvatarService,
        UserCacheService,
        { provide: CACHE_MANAGER, useValue: cache },
        { provide: ImagesService, useValue: images },
        { provide: AvatarRepository, useValue: repository },
      ],
    }).compile();
    service = moduleRef.get(AvatarService);
  });

  it('saves the avatar for its owner and invalidates list and profile caches', async () => {
    repository.avatarUpload.mockResolvedValue(avatar);
    await expect(service.avatarUpload(file, userId)).resolves.toEqual(avatar);
    expect(repository.avatarUpload).toHaveBeenCalledWith(userId, avatar.path);
    expect(images.removeImage).not.toHaveBeenCalled();
    expect(await cache.get('user:list')).toBeTypeOf('string');
    expect(await cache.get(`user:${userId}:version`)).toBeTypeOf('string');
  });

  it('rejects a sixth active avatar before uploading to S3', async () => {
    repository.findAvatarsByUserId.mockResolvedValue(
      Array.from({ length: 5 }, () => avatar),
    );
    await expect(service.avatarUpload(file, userId)).rejects.toThrow(
      UnprocessableEntityException,
    );
    expect(images.uploadImage).not.toHaveBeenCalled();
  });

  it.each([
    [{ userNotFound: true }, NotFoundException],
    [{ hasLimit: true }, UnprocessableEntityException],
    [{ isConflict: true }, ConflictException],
  ] as const)('removes the uploaded file after %o', async (result, error) => {
    repository.avatarUpload.mockResolvedValue(result);
    await expect(service.avatarUpload(file, userId)).rejects.toThrow(error);
    expect(images.removeImage).toHaveBeenCalledWith({ path: avatar.path });
    expect(await cache.get('user:list')).toBeUndefined();
  });

  it('forbids reading another user’s deleted avatars', async () => {
    await expect(
      service.avatarFindAll({
        userId,
        currentUserId: 'other',
        filters: { hasDeleted: true },
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(repository.findAvatarsByUserId).not.toHaveBeenCalled();
  });

  it('returns the owner’s deleted avatars on request', async () => {
    const query = {
      userId,
      currentUserId: userId,
      filters: { hasDeleted: true },
    };
    const deleted = { ...avatar, deletedAt: new Date() };
    repository.findAvatarsByUserId.mockResolvedValue([deleted]);
    await expect(service.avatarFindAll(query)).resolves.toEqual([deleted]);
    expect(repository.findAvatarsByUserId).toHaveBeenCalledWith(query);
  });

  it('does not invalidate the cache for a missing or foreign avatar', async () => {
    repository.avatarSoftDelete.mockResolvedValue({ count: 0 });
    await expect(service.avatarSoftDelete(avatar.id, userId)).rejects.toThrow(
      NotFoundException,
    );
    expect(await cache.get('user:list')).toBeUndefined();
  });

  it('changes the cached profile after deletion and again after restoration', async () => {
    repository.avatarSoftDelete.mockResolvedValue({ count: 1 });
    await service.avatarSoftDelete(avatar.id, userId);
    const key = `user:${userId}:version`;
    const version = await cache.get(key);
    expect(version).toBeTypeOf('string');
    repository.findDeletedAvatarById.mockResolvedValue({
      ...avatar,
      deletedAt: new Date(),
    });
    repository.avatarRestore.mockResolvedValue(avatar);
    await expect(service.avatarRestore(avatar.id, userId)).resolves.toEqual(
      avatar,
    );
    expect(await cache.get(key)).not.toBe(version);
  });
});

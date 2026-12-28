import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import { NotFoundException } from '@nestjs/common';
import { createCache } from 'cache-manager';
import * as bcrypt from 'bcrypt';
import { UserService } from './user.service.js';
import { UserRepository } from './user.repository.js';
import { UserCacheService } from './user-cache.service.js';
import { UserUpdateDto } from './dto/user-update.dto.js';
import { UserUpdatePasswordDto } from './dto/user-update-password.dto.js';
import type { UserResponse } from './types/user.types.js';
import { Prisma } from '@generated/prisma/client.js';
import { Role } from '@generated/prisma/enums.js';

vi.mock('bcrypt');

const userId = 'fe46a3d6-7f2a-41d4-b008-e7b8265c7de8';
const authorizedUser = { id: userId, role: Role.USER };
const versionKey = `user:${userId}:version`;

const userResponse: UserResponse = {
  id: userId,
  login: 'John Doe',
  email: 'johndoe@gmail.com',
  age: 24,
  aboutDescription: 'Lorem ipsum dolor sit amet',
  balance: new Prisma.Decimal(0),
  role: Role.USER,
  createdAt: new Date('2026-09-01T13:58:51.326Z'),
  updatedAt: new Date('2026-09-01T13:58:51.326Z'),
  deletedAt: null,
};

describe('UserService', () => {
  let userService: UserService;
  let userRepository: UserRepository;
  let cache: Cache;

  beforeEach(async () => {
    vi.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: CACHE_MANAGER,
          useValue: createCache({ ttl: 30_000 }),
        },
        {
          provide: UserRepository,
          useValue: {
            findMany: vi.fn(),
            findActiveUsers: vi.fn(),
            findById: vi.fn(),
            update: vi.fn(),
            findByIdWithPassword: vi.fn(),
            updatePassword: vi.fn(),
            softDeleteWithTokens: vi.fn(),
          },
        },
        UserCacheService,
      ],
    }).compile();

    userService = moduleRef.get(UserService);
    userRepository = moduleRef.get(UserRepository);
    cache = moduleRef.get(CACHE_MANAGER);
  });

  it('caches the two lists separately and invalidates both on update', async () => {
    const list = { users: [], page: 1, pageSize: 10, pages: 0, total: 0 };
    vi.mocked(userRepository.findMany).mockResolvedValue(list);
    vi.mocked(userRepository.findActiveUsers).mockResolvedValue(list);
    vi.mocked(userRepository.update).mockResolvedValue(userResponse);

    const loadLists = () =>
      Promise.all([userService.findMany({}), userService.findActiveUsers({})]);
    await loadLists();
    await loadLists();
    expect(userRepository.findMany).toHaveBeenCalledTimes(1);
    expect(userRepository.findActiveUsers).toHaveBeenCalledTimes(1);

    await userService.update(userId, { login: 'new login' });
    await loadLists();
    expect(userRepository.findMany).toHaveBeenCalledTimes(2);
    expect(userRepository.findActiveUsers).toHaveBeenCalledTimes(2);
  });

  describe('findMe', () => {
    it('reuses the profile but always returns the current role', async () => {
      const admin = { id: userId, role: Role.ADMIN };
      vi.mocked(userRepository.findById).mockResolvedValue({
        ...userResponse,
        role: Role.ADMIN,
      });

      await expect(userService.findMe(admin)).resolves.toMatchObject(admin);
      await expect(userService.findMe(authorizedUser)).resolves.toMatchObject({
        login: userResponse.login,
        role: Role.USER,
      });
      expect(userRepository.findById).toHaveBeenCalledExactlyOnceWith(userId);
      const version = await cache.get<string>(versionKey);

      expect(version).toBeDefined();
      expect(await cache.get(`user:${userId}:${version}`)).not.toHaveProperty(
        'role',
      );
    });

    it('ignores a late cache write from a read started before an update', async () => {
      const updated = { ...userResponse, login: 'new login' };
      vi.mocked(userRepository.update).mockResolvedValue(updated);
      vi.mocked(userRepository.findById)
        .mockImplementationOnce(async () => {
          await userService.update(userId, { login: updated.login });
          return userResponse;
        })
        .mockResolvedValueOnce(updated);

      await expect(userService.findMe(authorizedUser)).resolves.toMatchObject({
        login: userResponse.login,
      });
      await expect(userService.findMe(authorizedUser)).resolves.toMatchObject({
        login: updated.login,
      });
      expect(userRepository.findById).toHaveBeenCalledTimes(2);
    });

    it('does not cache a missing profile', async () => {
      vi.mocked(userRepository.findById).mockResolvedValue(null);
      await expect(userService.findMe(authorizedUser)).rejects.toThrow(
        NotFoundException,
      );
      const version = await cache.get<string>(versionKey);

      expect(version).toBeDefined();
      expect(await cache.get(`user:${userId}:${version}`)).not.toHaveProperty(
        'role',
      );
    });
  });

  describe('update', () => {
    it('updates the profile and invalidates its cache', async () => {
      const dto: UserUpdateDto = { login: 'new login' };
      vi.mocked(userRepository.update).mockResolvedValue(userResponse);

      await expect(userService.update(userId, dto)).resolves.toBe(userResponse);

      expect(userRepository.update).toHaveBeenCalledWith(userId, dto);
      expect(await cache.get(versionKey)).toBeTypeOf('string');
    });
  });

  describe('updatePassword', () => {
    it('verifies the old password and saves the hashed new password', async () => {
      const dto: UserUpdatePasswordDto = {
        oldPassword: 'old-password',
        newPassword: 'new-password',
      };
      const oldHash = 'hashed-old-password';
      const newHash = 'hashed-new-password';
      vi.mocked(userRepository.findByIdWithPassword).mockResolvedValue({
        ...userResponse,
        password: oldHash,
      });
      vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
      vi.mocked(bcrypt.hash).mockResolvedValue(newHash as never);
      vi.mocked(userRepository.updatePassword).mockResolvedValue(userResponse);

      await expect(userService.updatePassword(userId, dto)).resolves.toBe(
        userResponse,
      );

      expect(userRepository.findByIdWithPassword).toHaveBeenCalledWith(userId);
      expect(bcrypt.compare).toHaveBeenCalledWith(dto.oldPassword, oldHash);
      expect(bcrypt.hash).toHaveBeenCalledWith(dto.newPassword, 10);
      expect(userRepository.updatePassword).toHaveBeenCalledWith(
        userId,
        oldHash,
        newHash,
      );
      expect(await cache.get(versionKey)).toBeTypeOf('string');
    });
  });

  describe('softDelete', () => {
    it('soft delete user and delete all tokens', async () => {
      await expect(userService.softDelete(userId)).resolves.toBe('OK');

      expect(userRepository.softDeleteWithTokens).toHaveBeenCalledWith(userId);
      expect(await cache.get(versionKey)).toBeTypeOf('string');
    });
  });
});

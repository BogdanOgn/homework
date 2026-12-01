import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import * as bcrypt from 'bcrypt';
import { UserService } from './user.service.js';
import { UserRepository } from './user.repository.js';
import { ImagesService } from '@features/images/images.service.js';
import { UserUpdateDto } from './dto/user-update.dto.js';
import { UserUpdatePasswordDto } from './dto/user-update-password.dto.js';
import type { UserResponse } from './types/user.types.js';
import { Prisma } from '@generated/prisma/client.js';
import { Role } from '@generated/prisma/enums.js';

vi.mock('bcrypt');

const userId = 'fe46a3d6-7f2a-41d4-b008-e7b8265c7de8';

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
          useValue: {
            get: vi.fn(),
            set: vi.fn(),
            del: vi.fn(),
          },
        },
        {
          provide: UserRepository,
          useValue: {
            update: vi.fn(),
            findByIdWithPassword: vi.fn(),
            updatePassword: vi.fn(),
            softDeletewithToken: vi.fn(),
          },
        },
        {
          provide: ImagesService,
          useValue: {},
        },
      ],
    }).compile();

    userService = moduleRef.get(UserService);
    userRepository = moduleRef.get(UserRepository);
    cache = moduleRef.get(CACHE_MANAGER);
  });

  describe('update', () => {
    it('updates the profile and invalidates its cache', async () => {
      const dto: UserUpdateDto = { login: 'new login' };
      vi.mocked(userRepository.update).mockResolvedValue(userResponse);

      await expect(userService.update(userId, dto)).resolves.toBe(userResponse);

      expect(userRepository.update).toHaveBeenCalledWith(userId, dto);
      expect(cache.del).toHaveBeenCalledWith(`user:${userId}`);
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
      expect(cache.del).toHaveBeenCalledWith(`user:${userId}`);
    });
  });

  describe('softDelete', () => {
    it('soft delete user and delete all tokens', async () => {
      await expect(userService.softDelete(userId)).resolves.toBe('OK');

      expect(userRepository.softDeletewithToken).toHaveBeenCalledWith(userId);
      expect(cache.del).toHaveBeenCalledWith(`user:${userId}`);
    });
  });
});

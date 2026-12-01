import { UserService } from '@features/user/user.service.js';
import { AuthService } from './auth.service.js';
import { TokenService } from '@features/token/token.service.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import {
  UserResponse,
  UserResponseWithPassword,
} from '@features/user/types/user.types.js';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import * as bcrypt from 'bcrypt';
import { Prisma } from '@generated/prisma/client.js';
import { Role } from '@generated/prisma/enums.js';
import { IAccessTokenPayload } from '@app/common';

vi.mock('bcrypt');

const userId = 'fe46a3d6-7f2a-41d4-b008-e7b8265c7de8';

const existingUserLogin = 'John Doe';
const anotherUserLogin = 'Bob Doe';

const existingUserEmail = 'johndoe@gmail.com';
const anotherUserEmail = 'bobdoe@gmail.com';

const rawUserPassword = 'test-password';
const hashedUserPassword = 'hashed-test-password';

const refreshToken = 'test-refresh-token';

const userResponse: UserResponse = {
  id: userId,
  login: existingUserLogin,
  email: existingUserEmail,
  age: 24,
  aboutDescription: 'Lorem ipsum dolor sit amet',
  balance: new Prisma.Decimal(0),
  role: Role.USER,
  createdAt: new Date('2026-09-01T13:58:51.326Z'),
  updatedAt: new Date('2026-09-01T13:58:51.326Z'),
  deletedAt: null,
};

const userResponseWithPassword: UserResponseWithPassword = {
  ...userResponse,
  password: hashedUserPassword,
};

const tokenPayload: IAccessTokenPayload = {
  id: userId,
  login: existingUserLogin,
  email: existingUserEmail,
  role: Role.USER,
};

const registerUserRequest = {
  login: existingUserLogin,
  email: existingUserEmail,
  password: rawUserPassword,
  age: 24,
  aboutDescription:
    'Lorem ipsum dolor sit amet consectetur adipisicing elit...',
};

const loginUserRequest = {
  login: existingUserLogin,
  password: rawUserPassword,
};

const authResponse = {
  accessToken: 'test-access-token',
  refreshToken: 'test-refresh-token',
};

describe('AuthService', () => {
  let authService: AuthService;
  let userService: UserService;
  let tokenService: TokenService;
  let cache: Cache;

  beforeEach(async () => {
    vi.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: vi.fn(),
            set: vi.fn(),
            del: vi.fn(),
          },
        },
        {
          provide: UserService,
          useValue: {
            findByEmail: vi.fn(),
            findByLogin: vi.fn(),
            create: vi.fn(),
            findByLoginWithPassword: vi.fn(),
            findById: vi.fn(),
          },
        },
        {
          provide: TokenService,
          useValue: {
            generateTokens: vi.fn(),
            rotateTokens: vi.fn(),
            validateRefreshToken: vi.fn(),
            deleteManyByExpires: vi.fn(),
            deleteManyByToken: vi.fn(),
            deleteManyByUserId: vi.fn(),
          },
        },
      ],
    }).compile();

    authService = moduleRef.get(AuthService);
    userService = moduleRef.get(UserService);
    tokenService = moduleRef.get(TokenService);
    cache = moduleRef.get(CACHE_MANAGER);
  });

  describe('register', () => {
    it('failed register existing user by email', async () => {
      vi.mocked(userService.findByEmail).mockResolvedValue(userResponse);
      vi.mocked(userService.findByLogin).mockResolvedValue(null);

      await expect(
        authService.register({
          ...registerUserRequest,
          login: anotherUserLogin,
        }),
      ).rejects.toThrow(ConflictException);

      expect(userService.findByEmail).toHaveBeenCalledWith(existingUserEmail);

      expect(userService.create).not.toHaveBeenCalled();
      expect(tokenService.generateTokens).not.toHaveBeenCalled();
    });

    it('failed register existing user by login', async () => {
      vi.mocked(userService.findByEmail).mockResolvedValue(null);
      vi.mocked(userService.findByLogin).mockResolvedValue(userResponse);

      await expect(
        authService.register({
          ...registerUserRequest,
          email: anotherUserEmail,
        }),
      ).rejects.toThrow(ConflictException);

      expect(userService.findByLogin).toHaveBeenCalledWith(existingUserLogin);

      expect(userService.create).not.toHaveBeenCalled();
      expect(tokenService.generateTokens).not.toHaveBeenCalled();
    });

    it('failed register by email when login and email are both taken', async () => {
      vi.mocked(userService.findByEmail).mockResolvedValue(userResponse);
      vi.mocked(userService.findByLogin).mockResolvedValue(userResponse);

      await expect(authService.register(registerUserRequest)).rejects.toThrow(
        'User with this email already existing',
      );

      expect(userService.create).not.toHaveBeenCalled();
    });

    it('successfully register user', async () => {
      vi.mocked(userService.findByEmail).mockResolvedValue(null);
      vi.mocked(userService.findByLogin).mockResolvedValue(null);
      vi.mocked(bcrypt.hash).mockResolvedValue(hashedUserPassword as never);
      vi.mocked(userService.create).mockResolvedValue(userResponse);
      vi.mocked(tokenService.generateTokens).mockResolvedValue(authResponse);

      await expect(authService.register(registerUserRequest)).resolves.toEqual(
        authResponse,
      );

      expect(bcrypt.hash).toHaveBeenCalledWith(rawUserPassword, 10);

      expect(userService.create).toHaveBeenCalledWith({
        ...registerUserRequest,
        password: hashedUserPassword,
      });

      expect(tokenService.generateTokens).toHaveBeenCalledWith(userResponse);
    });
  });

  describe('login', () => {
    it('failed login by user not found', async () => {
      vi.mocked(userService.findByLoginWithPassword).mockResolvedValue(null);

      await expect(
        authService.login({
          ...loginUserRequest,
          login: anotherUserLogin,
        }),
      ).rejects.toThrow(UnauthorizedException);

      expect(userService.findByLoginWithPassword).toHaveBeenCalledWith(
        anotherUserLogin,
      );

      expect(bcrypt.compare).not.toHaveBeenCalled();
    });

    it('failed login by incorrect password', async () => {
      vi.mocked(userService.findByLoginWithPassword).mockResolvedValue(
        userResponseWithPassword,
      );
      vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

      await expect(authService.login(loginUserRequest)).rejects.toThrow(
        UnauthorizedException,
      );

      expect(bcrypt.compare).toHaveBeenCalledWith(
        rawUserPassword,
        hashedUserPassword,
      );

      expect(tokenService.deleteManyByExpires).not.toHaveBeenCalled();
      expect(tokenService.generateTokens).not.toHaveBeenCalled();
    });

    it('successfully login user', async () => {
      vi.mocked(userService.findByLoginWithPassword).mockResolvedValue(
        userResponseWithPassword,
      );
      vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
      vi.mocked(tokenService.generateTokens).mockResolvedValue(authResponse);

      await expect(authService.login(loginUserRequest)).resolves.toEqual(
        authResponse,
      );

      expect(bcrypt.compare).toHaveBeenCalledWith(
        rawUserPassword,
        hashedUserPassword,
      );

      expect(tokenService.deleteManyByExpires).toHaveBeenCalledWith(userId);

      expect(tokenService.generateTokens).toHaveBeenCalledWith(
        userResponseWithPassword,
      );
    });
  });

  describe('logout', () => {
    it('successfully logout user', async () => {
      vi.mocked(tokenService.validateRefreshToken).mockResolvedValue(
        tokenPayload,
      );

      await expect(authService.logout(refreshToken)).resolves.toBe('OK');

      expect(tokenService.validateRefreshToken).toHaveBeenCalledWith(
        refreshToken,
      );
      expect(cache.del).toHaveBeenCalledWith(`user:${userId}`);
      expect(tokenService.deleteManyByToken).toHaveBeenCalledWith(refreshToken);
    });
  });

  describe('logoutAll', () => {
    it('successfully logout user from all sessions', async () => {
      await expect(authService.logoutAll(userId)).resolves.toBe('OK');

      expect(tokenService.deleteManyByUserId).toHaveBeenCalledWith(userId);
      expect(cache.del).toHaveBeenCalledWith(`user:${userId}`);
    });
  });

  describe('refresh', () => {
    it('successfully refresh tokens', async () => {
      vi.mocked(tokenService.rotateTokens).mockResolvedValue(authResponse);

      await expect(
        authService.refresh(tokenPayload, refreshToken),
      ).resolves.toEqual(authResponse);

      expect(tokenService.rotateTokens).toHaveBeenCalledExactlyOnceWith(
        tokenPayload,
        refreshToken,
      );
    });
  });

  describe('validate', () => {
    it('rejects a missing user even when the profile is cached', async () => {
      vi.mocked(userService.findById).mockResolvedValue(null);
      vi.mocked(cache.get).mockResolvedValue(userResponse);

      await expect(authService.validate(userId)).rejects.toThrow(
        UnauthorizedException,
      );

      expect(userService.findById).toHaveBeenCalledWith(userId);
      expect(cache.get).not.toHaveBeenCalled();
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('successfully validate user from cache', async () => {
      const cachedUser = { ...userResponse };
      vi.mocked(userService.findById).mockResolvedValue(userResponse);
      vi.mocked(cache.get).mockResolvedValue(cachedUser);

      await expect(authService.validate(userId)).resolves.toBe(cachedUser);

      expect(userService.findById).toHaveBeenCalledWith(userId);
      expect(cache.get).toHaveBeenCalledWith(`user:${userId}`);
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('successfully validate user and cache it', async () => {
      vi.mocked(userService.findById).mockResolvedValue(userResponse);

      await expect(authService.validate(userId)).resolves.toBe(userResponse);

      expect(userService.findById).toHaveBeenCalledWith(userId);
      expect(cache.set).toHaveBeenCalledWith(
        `user:${userId}`,
        userResponse,
        30000,
      );
    });
  });
});

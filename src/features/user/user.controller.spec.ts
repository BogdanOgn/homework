import type { Server } from 'node:http';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  type ExecutionContext,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AccessTokenGuard } from '@auth/guards/auth.guard.js';
import { RoleGuard } from '@auth/guards/roles.guard.js';
import { Prisma } from '@generated/prisma/client.js';
import type { RequestWithUser, UserResponse } from './types/user.types.js';
import { Role } from '@generated/prisma/enums.js';
import { UserController } from './user.controller.js';
import { UserService } from './user.service.js';
import { UsersFiltersDto } from './dto/users-filters.dto.js';
import { UsersListResponseDto } from './dto/users-list-response.dto.js';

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

const filters: UsersFiltersDto = { page: 1, pageSize: 10 };

const {
  email: _email,
  role: _role,
  balance: _balance,
  ...publicUser
} = userResponse;
const findAllResult: UsersListResponseDto = {
  users: [{ ...publicUser, avatars: [] }],
  total: 42,
  pageSize: 10,
  page: 1,
  pages: 5,
};

const updateDto = { login: 'new login' };
const updated = { ...userResponse, login: 'new login' };

describe('UserController', () => {
  let app: INestApplication<Server>;
  let userController: UserController;
  let userService: UserService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UserController],
      providers: [
        {
          provide: UserService,
          useValue: {
            findMe: vi.fn(),
            findMany: vi.fn(),
            softDelete: vi.fn(),
            update: vi.fn(),
          },
        },
      ],
    })
      .overrideGuard(AccessTokenGuard)
      .useValue({
        canActivate(ctx: ExecutionContext) {
          ctx.switchToHttp().getRequest<RequestWithUser>().user = {
            id: userId,
            role: Role.USER,
          };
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
    userController = moduleRef.get(UserController);
    userService = moduleRef.get(UserService);
  });

  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('findAll', () => {
    it('return users list', async () => {
      vi.mocked(userService.findMany).mockResolvedValue(findAllResult);

      await expect(userController.findAll(filters)).resolves.toBe(
        findAllResult,
      );
      expect(userService.findMany).toHaveBeenCalledWith(filters);
    });
  });

  describe('delete', () => {
    it('delete user', async () => {
      vi.mocked(userService.softDelete).mockResolvedValue('OK');

      await expect(userController.delete(userId)).resolves.toBe('OK');
      expect(userService.softDelete).toHaveBeenCalledWith(userId);
    });
  });

  describe('PATCH /user', () => {
    it('rejects a missing body before calling the service', async () => {
      await request(app.getHttpServer()).patch('/user').expect(400);
      expect(userService.update).not.toHaveBeenCalled();
    });

    it.each([
      {},
      { login: null },
      { email: null },
      { age: null },
      { login: '   ' },
      { age: 17 },
      { password: 'forbidden' },
      { login: 'user', balance: '100.00' },
      { id: userId },
      { role: Role.ADMIN },
    ])('rejects invalid changes %o', async (body) => {
      await request(app.getHttpServer()).patch('/user').send(body).expect(400);
      expect(userService.update).not.toHaveBeenCalled();
    });

    it.each([
      [{ login: '  new login  ' }, updateDto],
      [{ email: '  User@Example.com ' }, { email: 'user@example.com' }],
      [{ age: 18 }, { age: 18 }],
      [{ aboutDescription: null }, { aboutDescription: null }],
      [{ aboutDescription: '  ' }, { aboutDescription: null }],
    ])('accepts a partial update %o', async (body, expected) => {
      vi.mocked(userService.update).mockResolvedValue(updated);
      await request(app.getHttpServer()).patch('/user').send(body).expect(200);
      expect(userService.update).toHaveBeenCalledExactlyOnceWith(
        userId,
        expected,
      );
    });
  });

  describe('me', () => {
    it('loads the profile for the authenticated user', async () => {
      const user = { id: userId, role: Role.USER };
      vi.mocked(userService.findMe).mockResolvedValue(userResponse);

      await expect(userController.me(user)).resolves.toEqual(userResponse);
      expect(userService.findMe).toHaveBeenCalledWith(user);
    });
  });
});

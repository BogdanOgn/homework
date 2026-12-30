import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  AuthorizedUser,
  ICreateUserData,
  UpdateUserData,
  UserResponse,
  UserResponseWithPassword,
  UserWriteResult,
} from './types/user.types.js';
import { UsersFiltersDto } from './dto/users-filters.dto.js';
import { UsersListResponseDto } from './dto/users-list-response.dto.js';
import { UserActiveFiltersDto } from './dto/user-active-filters.dto.js';
import { SORT_BY_USERS } from '@common/enums/sort-by.enum.js';
import { SORT_ORDER } from '@common/enums/sort-order.enum.js';
import { Prisma } from '@generated/prisma/client.js';

@Injectable()
export class UserRepository {
  constructor(private readonly prismaService: PrismaService) {}

  async create(dto: ICreateUserData): Promise<UserWriteResult> {
    const user = await this.prismaService.user
      .create({
        omit: {
          password: true,
        },
        data: dto,
      })
      .catch((error: unknown) => this.throwUserWriteError(error));

    return user;
  }

  async findMany(filters: UsersFiltersDto): Promise<UsersListResponseDto> {
    const pageSize = filters.pageSize ?? 10;
    const page = filters.page ?? 1;

    const orderBy = {
      [filters.sortBy ?? SORT_BY_USERS.LOGIN]:
        filters.sortOrder ?? SORT_ORDER.ASC,
    };

    const where = {
      login: {
        contains: filters.search,
        mode: 'insensitive',
      },
      deletedAt: null,
    } as const;

    const [total, users] = await Promise.all([
      this.prismaService.user.count({ where }),
      this.prismaService.user.findMany({
        omit: {
          password: true,
          role: true,
          balance: true,
          email: true,
        },
        where,
        include: {
          avatars: {
            where: {
              deletedAt: null,
            },
          },
        },
        take: pageSize,
        skip: (page - 1) * pageSize,
        orderBy,
      }),
    ]);

    return {
      users,
      total,
      pageSize,
      page,
      pages: total > 0 ? Math.ceil(total / pageSize) : 0,
    };
  }

  async findByEmail(email: string): Promise<UserResponse | null> {
    const user = await this.prismaService.user.findUnique({
      omit: {
        password: true,
      },
      where: { email },
      include: {
        avatars: true,
      },
    });

    return user;
  }

  async findByLogin(login: string): Promise<UserResponse | null> {
    const user = await this.prismaService.user.findUnique({
      omit: {
        password: true,
      },
      where: { login },
      include: {
        avatars: true,
      },
    });

    return user;
  }

  async findByLoginWithPassword(
    login: string,
  ): Promise<UserResponseWithPassword | null> {
    const user = await this.prismaService.user.findUnique({
      where: { login, deletedAt: null },
    });

    return user;
  }

  async findById(id: string): Promise<UserResponse | null> {
    const user = await this.prismaService.user.findUnique({
      omit: {
        password: true,
      },
      where: { id, deletedAt: null },
      include: {
        avatars: {
          where: {
            deletedAt: null,
          },
        },
      },
    });

    return user;
  }

  async findByIdWithPassword(
    id: string,
  ): Promise<UserResponseWithPassword | null> {
    const user = await this.prismaService.user.findUnique({
      where: { id, deletedAt: null },
      include: {
        avatars: {
          where: {
            deletedAt: null,
          },
        },
      },
    });

    return user;
  }

  async findAuthorizationUser(id: string): Promise<AuthorizedUser | null> {
    return this.prismaService.user.findUnique({
      where: { id, deletedAt: null },
      select: { id: true, role: true },
    });
  }

  async softDeleteWithTokens(id: string): Promise<void> {
    await this.prismaService.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          deletedAt: new Date(),
        },
      });
      await tx.avatar.updateMany({
        where: {
          userId: id,
          deletedAt: null,
        },
        data: {
          deletedAt: new Date(),
        },
      });
      await tx.refreshToken.deleteMany({
        where: { userId: id },
      });
    });
  }

  async update(id: string, dto: UpdateUserData): Promise<UserWriteResult> {
    const user = await this.prismaService.user
      .update({
        omit: {
          password: true,
        },
        where: { id, deletedAt: null },
        data: {
          login: dto.login,
          email: dto.email,
          aboutDescription: dto.aboutDescription,
          age: dto.age,
        },
        include: {
          avatars: {
            where: { deletedAt: null },
          },
        },
      })
      .catch((error: unknown) => this.throwUserWriteError(error));

    return user;
  }

  async updatePassword(
    id: string,
    oldPassword: string,
    hashedPassword: string,
  ): Promise<UserResponse | null> {
    const [user] = await this.prismaService.user.updateManyAndReturn({
      omit: {
        password: true,
      },
      where: { id, deletedAt: null, password: oldPassword },
      data: {
        password: hashedPassword,
      },
    });

    return user ?? null;
  }

  async findActiveUsers(
    filters: UserActiveFiltersDto,
  ): Promise<UsersListResponseDto> {
    const pageSize = filters.pageSize ?? 10;
    const page = filters.page ?? 1;

    const usersWithAvatars = await this.prismaService.avatar.groupBy({
      by: ['userId'],
      where: { deletedAt: null },
      having: {
        id: { _count: { gt: 2 } },
      },
    });

    const usersIdsWithAvatars = usersWithAvatars.map((user) => user.userId);

    const where: Prisma.UserWhereInput = {
      id: {
        in: usersIdsWithAvatars,
      },
      aboutDescription: { not: null, notIn: [''] },
      deletedAt: null,
      age: {
        gte: filters.minAge,
        lte: filters.maxAge,
      },
    };

    const [total, users] = await Promise.all([
      this.prismaService.user.count({ where }),
      this.prismaService.user.findMany({
        omit: {
          password: true,
          role: true,
          balance: true,
          email: true,
        },
        where,

        include: {
          avatars: {
            where: {
              deletedAt: null,
            },
            orderBy: {
              createdAt: SORT_ORDER.ASC,
            },
            take: -1,
          },
        },

        take: pageSize,
        skip: (page - 1) * pageSize,
      }),
    ]);

    return {
      users,
      total,
      pageSize,
      page,
      pages: total > 0 ? Math.ceil(total / pageSize) : 0,
    };
  }

  private throwUserWriteError(
    error: unknown,
  ): { userConflict: true } | { userNotFound: true } {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return { userConflict: true };
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      return { userNotFound: true };
    }
    throw error;
  }
}

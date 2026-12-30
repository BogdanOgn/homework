import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { UserRepository } from './user.repository.js';
import type {
  AuthorizedUser,
  ICreateUserData,
  UserResponse,
  UserResponseWithPassword,
} from './types/user.types.js';
import { UsersFiltersDto } from './dto/users-filters.dto.js';
import { UsersListResponseDto } from './dto/users-list-response.dto.js';
import { UserUpdateDto } from './dto/user-update.dto.js';
import { UserActiveFiltersDto } from './dto/user-active-filters.dto.js';
import { UserCacheService } from '@features/user/user-cache.service.js';
import { UserUpdatePasswordDto } from './dto/user-update-password.dto.js';
import { bcryptCompare, bcryptHash } from '@common/helpers/bcrypt.js';

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);

  constructor(
    private readonly userCache: UserCacheService,
    private readonly userRepository: UserRepository,
  ) {}

  async create(dto: ICreateUserData): Promise<UserResponse> {
    const user = await this.userRepository.create(dto);
    if ('userConflict' in user) {
      throw new ConflictException('Login or email already exists');
    }
    if ('userNotFound' in user) {
      throw new NotFoundException('User not found');
    }
    await this.userCache.invalidate();

    return user;
  }

  async findMany(filters: UsersFiltersDto): Promise<UsersListResponseDto> {
    return this.userCache.getList('users', filters, () =>
      this.userRepository.findMany(filters),
    );
  }

  async findByEmail(email: string): Promise<UserResponse | null> {
    return this.userRepository.findByEmail(email);
  }

  async findByLogin(login: string): Promise<UserResponse | null> {
    return this.userRepository.findByLogin(login);
  }

  async findByLoginWithPassword(
    login: string,
  ): Promise<UserResponseWithPassword | null> {
    return this.userRepository.findByLoginWithPassword(login);
  }

  async findById(id: string): Promise<UserResponse | null> {
    return await this.userRepository.findById(id);
  }

  async findByIdWithPassword(
    id: string,
  ): Promise<UserResponseWithPassword | null> {
    return await this.userRepository.findByIdWithPassword(id);
  }

  findAuthorizationUser(id: string): Promise<AuthorizedUser | null> {
    return this.userRepository.findAuthorizationUser(id);
  }

  async findMe({ id, role }: AuthorizedUser): Promise<UserResponse> {
    const profile = await this.userCache.getProfile(id, () =>
      this.userRepository.findById(id),
    );
    if (!profile) throw new NotFoundException('User not found');
    return { ...profile, role };
  }

  async softDelete(id: string): Promise<string> {
    await this.userRepository.softDeleteWithTokens(id);
    await this.userCache.invalidate(id);

    return 'OK';
  }

  async update(id: string, dto: UserUpdateDto): Promise<UserResponse> {
    const user = await this.userRepository.update(id, dto);
    if ('userConflict' in user) {
      throw new ConflictException('Login or email already exists');
    }
    if ('userNotFound' in user) {
      throw new NotFoundException('User not found');
    }
    await this.userCache.invalidate(id);

    return user;
  }

  async updatePassword(
    userId: string,
    dto: UserUpdatePasswordDto,
  ): Promise<UserResponse> {
    const { oldPassword, newPassword } = dto;

    if (oldPassword === newPassword) {
      throw new BadRequestException(
        'The new password must be different from the old one',
      );
    }

    const user = await this.findByIdWithPassword(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const verifyPassword = await bcryptCompare(oldPassword, user.password);

    if (!verifyPassword) {
      this.logger.warn(
        { userId: user.id },
        '[Password update]: Failed update user password',
      );
      throw new BadRequestException('The password does not match');
    }

    const hashedPassword = await bcryptHash(newPassword);

    const updatedUser = await this.userRepository.updatePassword(
      userId,
      user.password,
      hashedPassword,
    );

    if (!updatedUser) {
      throw new ConflictException(
        'Password change could not be completed. Reload and try again',
      );
    }
    await this.userCache.invalidate(userId);

    this.logger.log(
      { userId: user.id },
      '[Password update]: Update user password',
    );
    return updatedUser;
  }

  async findActiveUsers(
    filters: UserActiveFiltersDto,
  ): Promise<UsersListResponseDto> {
    return this.userCache.getList('activeUsers', filters, () =>
      this.userRepository.findActiveUsers(filters),
    );
  }
}

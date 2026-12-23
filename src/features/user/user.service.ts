import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { UserRepository } from './user.repository.js';
import type {
  AuthorizedUser,
  deletedAvatarPaths,
  findAllAvatarsProps,
  IBalanceTransferResponse,
  ICreateUserData,
  UserResponse,
  UserResponseWithPassword,
  UserUploadAvatarResponse,
} from './types/user.types.js';
import { UsersFiltersDto } from './dto/users-filters.dto.js';
import { UsersListResponseDto } from './dto/users-list-response.dto.js';
import { UserUpdateDto } from './dto/user-update.dto.js';
import { IUploadedMulterFile } from '@providers/files/s3/interfaces/upload-file.interface.js';
import { ImagesService } from '@features/images/images.service.js';
import { FOLDERS } from '@features/images/enums/folder.enum.js';
import { UserActiveFiltersDto } from './dto/user-active-filters.dto.js';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import { UserBalanceTransferDto } from './dto/user-balance-transfer.dto.js';
import { UserBalanceTransferHistoryFiltersDto } from './dto/user-balance-transfer-history-filters.dto.js';
import { UserBalanceTransferHistoryListResponseDto } from './dto/user-balance-transfer-history-list-response.dto.js';
import { randomUUID } from 'crypto';
import { UserUpdatePasswordDto } from './dto/user-update-password.dto.js';
import { bcryptCompare, bcryptHash } from '@common/helpers/bcrypt.js';

@Injectable()
export class UserService {
  private readonly logger = new Logger('UserService');
  private readonly LIST_VERSION = 'user:list';

  constructor(
    @Inject(CACHE_MANAGER) private cache: Cache,
    private readonly userRepository: UserRepository,
    private readonly imagesService: ImagesService,
  ) {}

  async create(dto: ICreateUserData): Promise<UserResponse> {
    const user = await this.userRepository.create(dto);
    if ('userConflict' in user) {
      throw new ConflictException('Login or email alredy exist');
    }
    await this.invalidateUserCache();

    return user;
  }

  async findMany(filters: UsersFiltersDto): Promise<UsersListResponseDto> {
    const version = await this.getCacheVersion(this.LIST_VERSION);
    const cacheKey = `users:${version}:${JSON.stringify(filters)}`;

    const cached = await this.cache.get<UsersListResponseDto>(cacheKey);

    if (cached) {
      this.logger.log(`[Cache Hit]: ${cacheKey}`);

      return cached;
    }

    const users = await this.userRepository.findMany(filters);

    if (users) {
      await this.cache.set(cacheKey, users, 30000);
    }

    this.logger.log(`[Cache Miss]: ${cacheKey}`);
    return users;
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
    const version = await this.getCacheVersion(this.userVersionKey(id));
    const cacheKey = `user:${id}:${version}`;

    const cached = await this.cache.get<Omit<UserResponse, 'role'>>(cacheKey);

    if (cached) {
      this.logger.log(`[Cache Hit]: ${cacheKey}`);

      return { ...cached, role };
    }

    const user = await this.userRepository.findById(id);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const { role: _role, ...profile } = user;

    await this.cache.set(cacheKey, profile);

    this.logger.log(`[Cache Miss]: ${cacheKey}`);
    return { ...profile, role };
  }

  async softDelete(id: string): Promise<string> {
    await this.userRepository.softDeletewithToken(id);
    await this.invalidateUserCache(id);

    return 'OK';
  }

  async update(id: string, dto: UserUpdateDto): Promise<UserResponse> {
    const user = await this.userRepository.update(id, dto);
    if ('userConflict' in user) {
      throw new ConflictException('Login or email alredy exist');
    }
    await this.invalidateUserCache(id);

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
    await this.invalidateUserCache(userId);

    this.logger.log(
      { userId: user.id },
      '[Password update]: Update user password',
    );
    return updatedUser;
  }

  async avatarUpload(
    file: IUploadedMulterFile,
    userId: string,
  ): Promise<UserUploadAvatarResponse> {
    let avatar:
      | UserUploadAvatarResponse
      | { hasLimit: true }
      | { isConflict: true }
      | { userNotFound: true };

    const images = await this.userRepository.findAvatarsByUserId({ userId });

    if (images.length >= 5) {
      throw new UnprocessableEntityException('Image upload limit exceeded');
    }

    const { path } = await this.imagesService.uploadImage(
      file,
      FOLDERS.AVATARS,
    );

    try {
      avatar = await this.userRepository.avatarUpload(userId, path);

      if ('userNotFound' in avatar) {
        throw new NotFoundException('User not found');
      }
      if ('hasLimit' in avatar) {
        throw new UnprocessableEntityException('Image upload limit exceeded');
      }
      if ('isConflict' in avatar) {
        throw new ConflictException(
          'Too many concurrent avatar uploads, try again later',
        );
      }
    } catch (error: unknown) {
      await this.imagesService.removeImage({ path });

      if (error instanceof HttpException) throw error;

      this.logger.error(
        { path, error },
        '[Avatar Upload]: Failed to upload avatar',
      );

      throw new BadGatewayException('The file could not be uploaded');
    }

    await this.invalidateUserCache(userId);

    this.logger.log({ userId, path }, '[Avatar Upload]: Upload avatar');

    return avatar;
  }

  async avatarSoftDelete(avatarId: string, userId: string): Promise<string> {
    const { count } = await this.userRepository.avatarSoftDelete(
      avatarId,
      userId,
    );
    await this.invalidateUserCache(userId);

    if (count === 0) {
      throw new NotFoundException('There are no images to delete');
    }

    return 'OK';
  }

  async avatarRestore(
    avatarId: string,
    userId: string,
  ): Promise<UserUploadAvatarResponse> {
    try {
      const images = await this.userRepository.findAvatarsByUserId({ userId });
      if (images.length >= 5) {
        throw new UnprocessableEntityException('Image upload limit exceeded');
      }

      const deletedAvatar = await this.userRepository.findDeletedAvatarById(
        avatarId,
        userId,
      );

      if (!deletedAvatar) {
        throw new NotFoundException('Deleted image not found');
      }

      const restoredAvatar = await this.userRepository.avatarRestore(
        avatarId,
        userId,
      );

      if ('hasLimit' in restoredAvatar) {
        throw new UnprocessableEntityException('Image upload limit exceeded');
      }
      if ('isConflict' in restoredAvatar) {
        throw new ConflictException(
          'Too many concurrent avatar restore, try again later',
        );
      }
      if ('avatarNotFound' in restoredAvatar) {
        throw new NotFoundException('Deleted image not found');
      }

      await this.invalidateUserCache(userId);

      return restoredAvatar;
    } catch (error: unknown) {
      if (error instanceof HttpException) throw error;

      throw new BadGatewayException('The file could not be restored');
    }
  }

  async avatarFindAll({
    userId,
    currentUserId,
    filters,
  }: findAllAvatarsProps): Promise<UserUploadAvatarResponse[]> {
    if (userId !== currentUserId && filters?.hasDeleted) {
      throw new ForbiddenException('Forbidden access');
    }

    return await this.userRepository.findAvatarsByUserId({
      userId,
      currentUserId,
      filters,
    });
  }

  async findActiveUsers(
    filters: UserActiveFiltersDto,
  ): Promise<UsersListResponseDto> {
    const version = await this.getCacheVersion(this.LIST_VERSION);
    const cacheKey = `activeUsers:${version}:${JSON.stringify(filters)}`;

    const cached = await this.cache.get<UsersListResponseDto>(cacheKey);

    if (cached) {
      this.logger.log(`[Cache Hit]: ${cacheKey}`);

      return cached;
    }

    const users = await this.userRepository.findActiveUsers(filters);

    if (users) {
      await this.cache.set(cacheKey, users, 30000);
    }
    this.logger.log(`[Cache Miss]: ${cacheKey}`);

    return users;
  }

  async balanceTransfer(
    transferDto: UserBalanceTransferDto,
    userId: string,
    idempotencyKey: string,
  ): Promise<IBalanceTransferResponse> {
    const { recipientId, balance } = transferDto;

    if (!idempotencyKey) {
      throw new BadRequestException('Idempotency key is required');
    }

    if (userId === recipientId) {
      throw new BadRequestException('Unable to transfer funds to yourself');
    }

    const senderUser = await this.findById(userId);
    const recipientUser = await this.findById(recipientId);

    if (!senderUser) {
      throw new NotFoundException('Sender User not found');
    }

    if (!recipientUser) {
      throw new NotFoundException('Recipient User not found');
    }

    const transfer = await this.userRepository.balanceTransfer(
      userId,
      recipientId,
      balance,
      idempotencyKey,
    );

    if (!transfer) {
      throw new ConflictException('The transaction is currently not possible');
    }

    if ('idempotencyKeyException' in transfer) {
      throw new ConflictException('Idempotency key already used');
    }

    if ('balanceException' in transfer) {
      throw new BadRequestException('Not enough balance');
    }

    if ('senderNotFound' in transfer) {
      throw new NotFoundException('Sender not found');
    }

    if ('recipientNotFound' in transfer) {
      throw new NotFoundException('Recipient not found');
    }

    if ('isConflict' in transfer) {
      throw new ConflictException('Retry the transfer');
    }

    if ('recipientBalanceExceeded' in transfer) {
      throw new ConflictException(
        'Transfer would exceed the recipient balance limit',
      );
    }

    await this.invalidateUserCache(userId, recipientId);

    this.logger.log(
      { userId, recipient: recipientId },
      '[Balance Transfer]: Transfer balance',
    );

    return transfer;
  }

  async balanceTransferHistory(
    filters: UserBalanceTransferHistoryFiltersDto,
    userId: string,
  ): Promise<UserBalanceTransferHistoryListResponseDto> {
    return await this.userRepository.getBalanceTransferHistory(filters, userId);
  }

  async findAllPathsDeletedAvatar(take: number): Promise<deletedAvatarPaths[]> {
    return await this.userRepository.findAllPathsDeletedAvatar(take);
  }

  async clearAllDeletedAvatar(
    ids: string[],
    cleanupStartedAt: Date,
  ): Promise<void> {
    await this.userRepository.clearAllDeletedAvatar(ids, cleanupStartedAt);
  }

  private userVersionKey(id: string): string {
    return `user:${id}:version`;
  }

  private async getCacheVersion(key: string): Promise<string> {
    return (await this.cache.get<string>(key)) ?? '0';
  }

  private async invalidateUserCache(...userIds: string[]): Promise<void> {
    try {
      await Promise.all([
        this.cache.set(this.LIST_VERSION, randomUUID(), 60000),
        ...userIds.map((id) =>
          this.cache.set(this.userVersionKey(id), randomUUID(), 0),
        ),
      ]);
    } catch (error: unknown) {
      this.logger.warn({ userIds, error }, 'Failed to invalidate user cache');
    }
  }
}

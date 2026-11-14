import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { UserRepository } from './user.repository.js';
import type {
  deletedAvatarPaths,
  IBalanceTransferClientResponse,
  BalanceTransfer,
  ICreateUserData,
  UpdateUserData,
  UserResponse,
  UserResponseWithPassword,
  UserUploadAvatarResponse,
} from './types/user.types.js';
import { UsersFiltersDto } from './dto/users-filters.dto.js';
import { UsersListResponseDto } from './dto/users-list-response.dto.js';
import { TokenService } from '@features/token/token.service.js';
import { UserUpdateDto } from './dto/user-update.dto.js';
import * as bcrypt from 'bcrypt';
import { IUploadedMulterFile } from '@providers/files/s3/interfaces/upload-file.interface.js';
import { ImagesService } from '@features/images/images.service.js';
import { FOLDERS } from '@features/images/enums/folder.enum.js';
import { UserAvatarFilters } from './dto/user-avatar-filters.dto.js';
import { UserActiveFiltersDto } from './dto/user-active-filters.dto.js';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import { UserBalanceTransferDto } from './dto/user-balance-transfer.dto.js';
import { UserBalanceTransferHistoryFiltersDto } from './dto/user-balance-transfer-history-filters.dto.js';
import { UserBalanceTransferHistoryListResponseDto } from './dto/user-balance-transfer-history-list-response.dto.js';
import { randomUUID } from 'crypto';
import { ClientKafka } from '@nestjs/microservices';
import { ITransferNotification, NOTIFICATION_SERVICE } from '@app/common';

@Injectable()
export class UserService {
  private readonly logger = new Logger('UserService');
  private readonly LIST_VERSION = 'user:list';

  constructor(
    @Inject(CACHE_MANAGER) private cache: Cache,
    @Inject(NOTIFICATION_SERVICE) private notificationClient: ClientKafka,
    private readonly userRepository: UserRepository,
    private readonly tokenService: TokenService,
    private readonly imagesService: ImagesService,
  ) {}

  async create(dto: ICreateUserData): Promise<UserResponse> {
    const user = await this.userRepository.create(dto);
    await this.invalidateListCache();

    return user;
  }

  async findMany(filters: UsersFiltersDto): Promise<UsersListResponseDto> {
    const version = await this.getCacheVersion();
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

  async softDelete(id: string): Promise<string> {
    await this.userRepository.softDelete(id);
    await this.tokenService.deleteManyByUserId(id);
    await this.invalidateListCache(id);

    return 'OK';
  }

  async update(id: string, dto: UserUpdateDto): Promise<UserResponse> {
    const updatedData: UpdateUserData = dto.password
      ? { ...dto, password: await bcrypt.hash(dto.password, 10) }
      : dto;

    const user = await this.userRepository.update(id, updatedData);
    await this.invalidateListCache(id);

    return user;
  }

  async avatarUpload(
    file: IUploadedMulterFile,
    userId: string,
  ): Promise<UserUploadAvatarResponse> {
    const images = await this.userRepository.findAvatarsByUserId(userId);

    if (images.length >= 5) {
      throw new UnprocessableEntityException('Image upload limit exceeded');
    }

    const { path } = await this.imagesService.uploadImage(
      file,
      FOLDERS.AVATARS,
    );

    try {
      const avatar = await this.userRepository.avatarUpload(userId, path);

      if ('hasLimit' in avatar) {
        throw new UnprocessableEntityException('Image upload limit exceeded');
      }
      if ('isConflict' in avatar) {
        throw new ConflictException(
          'Too many concurrent avatar uploads, try again later',
        );
      }

      await this.invalidateListCache(userId);

      this.logger.log({ userId, path }, '[Avatar Upload]: Upload avatar');

      return avatar;
    } catch (error: unknown) {
      await this.imagesService.removeImage({ path });

      if (error instanceof HttpException) throw error;

      this.logger.error(
        { path, error },
        '[Avatar Upload]: Failed to upload avatar',
      );

      throw new BadGatewayException('The file could not be uploaded');
    }
  }

  async avatarSoftDelete(avatarId: string, userId: string): Promise<string> {
    await this.userRepository.avatarSoftDelete(avatarId, userId);
    await this.invalidateListCache(userId);

    return 'OK';
  }

  async avatarRestore(
    avatarId: string,
    userId: string,
  ): Promise<UserUploadAvatarResponse> {
    try {
      const images = await this.userRepository.findAvatarsByUserId(userId);
      if (images.length >= 5) {
        throw new UnprocessableEntityException('Image upload limit exceeded');
      }

      const deletedAvatar =
        await this.userRepository.findDeletedAvatarById(avatarId);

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

      await this.invalidateListCache(userId);

      return restoredAvatar;
    } catch (error: unknown) {
      if (error instanceof HttpException) throw error;

      throw new BadGatewayException('The file could not be restored');
    }
  }

  async avatarFindAll(
    userId: string,
    filters: UserAvatarFilters,
  ): Promise<UserUploadAvatarResponse[]> {
    return await this.userRepository.findAvatarsByUserId(userId, filters);
  }

  async findActiveUsers(
    filters: UserActiveFiltersDto,
  ): Promise<UsersListResponseDto> {
    const version = await this.getCacheVersion();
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
  ): Promise<IBalanceTransferClientResponse> {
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

    await this.invalidateListCache(userId, recipientId);

    this.logger.log(
      { userId, recipient: recipientId },
      '[Balance Transfer]: Transfer balanсe',
    );

    const notificationEvent: ITransferNotification = {
      eventId: transfer.id,
      fromUserId: transfer.senderId,
      toUserId: transfer.recipientId,
      amount: String(transfer.sendedBalance),
      occurredAt: transfer.createdAt.toISOString(),
    };

    this.notificationClient.emit('balance_transfer_created', notificationEvent);

    return this.transferResponse(transfer);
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

  async clearAllDeletedAvatar(paths: string[]): Promise<void> {
    await this.userRepository.clearAllDeletedAvatar(paths);
  }

  private async getCacheVersion(): Promise<string> {
    return (await this.cache.get(this.LIST_VERSION)) ?? '0';
  }

  private async invalidateListCache(...userIds: string[]): Promise<void> {
    await Promise.all([
      this.cache.set(this.LIST_VERSION, randomUUID(), 60000),
      ...userIds.map((id) => this.cache.del(`user:${id}`)),
    ]);
  }

  private transferResponse(
    data: BalanceTransfer,
  ): IBalanceTransferClientResponse {
    return {
      oldBalance: +data.senderOldBalance,
      newBalance: +data.senderNewBalance,
      senderLogin: data.senderLogin,
      recipientLogin: data.recipientLogin,
    };
  }
}

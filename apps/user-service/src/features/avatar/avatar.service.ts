import {
  BadGatewayException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { IUploadedMulterFile } from '@providers/files/s3/interfaces/upload-file.interface.js';
import { ImagesService } from '@features/images/images.service.js';
import { FOLDERS } from '@features/images/enums/folder.enum.js';
import { UserCacheService } from '@features/user/user-cache.service.js';
import {
  AvatarUploadResult,
  DeletedAvatarPaths,
  FindAllAvatarsProps,
  UploadAvatarResponse,
} from './types/avatar.types.js';
import { MAX_ACTIVE_AVATARS } from './constants/avatar.constant.js';
import { AvatarRepository } from './avatar.repository.js';

@Injectable()
export class AvatarService {
  private readonly logger = new Logger(AvatarService.name);

  constructor(
    private readonly userCache: UserCacheService,
    private readonly avatarRepository: AvatarRepository,
    private readonly imagesService: ImagesService,
  ) {}

  async avatarUpload(
    file: IUploadedMulterFile,
    userId: string,
  ): Promise<UploadAvatarResponse> {
    let avatar: AvatarUploadResult;

    const images = await this.avatarRepository.findAvatarsByUserId({ userId });

    if (images.length >= MAX_ACTIVE_AVATARS) {
      throw new UnprocessableEntityException('Image upload limit exceeded');
    }

    const { path } = await this.imagesService.uploadImage(
      file,
      FOLDERS.AVATARS,
    );

    try {
      avatar = await this.avatarRepository.avatarUpload(userId, path);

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

    await this.userCache.invalidate(userId);

    this.logger.log({ userId, path }, '[Avatar Upload]: Upload avatar');

    return avatar;
  }

  async avatarSoftDelete(avatarId: string, userId: string): Promise<string> {
    const { count } = await this.avatarRepository.avatarSoftDelete(
      avatarId,
      userId,
    );
    if (count === 0) {
      throw new NotFoundException('There are no images to delete');
    }

    await this.userCache.invalidate(userId);
    return 'OK';
  }

  async avatarRestore(
    avatarId: string,
    userId: string,
  ): Promise<UploadAvatarResponse> {
    try {
      const images = await this.avatarRepository.findAvatarsByUserId({
        userId,
      });
      if (images.length >= MAX_ACTIVE_AVATARS) {
        throw new UnprocessableEntityException('Image upload limit exceeded');
      }

      const deletedAvatar = await this.avatarRepository.findDeletedAvatarById(
        avatarId,
        userId,
      );

      if (!deletedAvatar) {
        throw new NotFoundException('Deleted image not found');
      }

      const restoredAvatar = await this.avatarRepository.avatarRestore(
        avatarId,
        userId,
      );

      if ('userNotFound' in restoredAvatar) {
        throw new NotFoundException('User not found');
      }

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

      await this.userCache.invalidate(userId);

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
  }: FindAllAvatarsProps): Promise<UploadAvatarResponse[]> {
    if (userId !== currentUserId && filters?.hasDeleted) {
      throw new ForbiddenException('Forbidden access');
    }

    return await this.avatarRepository.findAvatarsByUserId({
      userId,
      currentUserId,
      filters,
    });
  }

  async findAllPathsDeletedAvatar(take: number): Promise<DeletedAvatarPaths[]> {
    return await this.avatarRepository.findAllPathsDeletedAvatar(take);
  }

  async clearAllDeletedAvatar(
    ids: string[],
    cleanupStartedAt: Date,
  ): Promise<void> {
    await this.avatarRepository.clearAllDeletedAvatar(ids, cleanupStartedAt);
  }
}

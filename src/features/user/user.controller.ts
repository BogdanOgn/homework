import {
  Body,
  Controller,
  FileTypeValidator,
  Param,
  ParseFilePipe,
  ParseUUIDPipe,
  Query,
  UploadedFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthorizedUserData } from '@auth/decorators/authorized-user-data.decorator.js';
import { UserService } from './user.service.js';
import {
  ApiMe,
  ApiFindAll,
  ApiDelete,
  ApiUpdate,
  ApiAvatarUpload,
  ApiAvatarDelete,
  ApiAvatarFindAll,
  ApiFindActiveUsers,
  ApiAvatarRestore,
  ApiBalanceTransfer,
  ApiBalanceTransferHistory,
  ApiUpdatePassword,
} from './decorators/api-user.decorator.js';
import { UsersFiltersDto } from './dto/users-filters.dto.js';
import type {
  AuthorizedUser,
  IBalanceTransferResponse,
  UserResponse,
  UserUploadAvatarResponse,
} from './types/user.types.js';
import { UserUpdateDto } from './dto/user-update.dto.js';
import { UsersListResponseDto } from './dto/users-list-response.dto.js';
import type { IUploadedMulterFile } from '@providers/files/s3/interfaces/upload-file.interface.js';
import { UserAvatarFilters } from './dto/user-avatar-filters.dto.js';
import { UserActiveFiltersDto } from './dto/user-active-filters.dto.js';
import { UserBalanceTransferDto } from './dto/user-balance-transfer.dto.js';
import { UserBalanceTransferHistoryFiltersDto } from './dto/user-balance-transfer-history-filters.dto.js';
import { IdempotencyKey } from '@common/decorators/idempotency-key.decorator.js';
import { UserBalanceTransferHistoryListResponseDto } from './dto/user-balance-transfer-history-list-response.dto.js';
import { UserUpdatePasswordDto } from './dto/user-update-password.dto.js';

@ApiTags('User')
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @ApiFindAll()
  findAll(@Query() filters: UsersFiltersDto): Promise<UsersListResponseDto> {
    const users = this.userService.findMany(filters);

    return users;
  }

  @ApiFindActiveUsers()
  async findActiveUsers(
    @Query() filters: UserActiveFiltersDto,
  ): Promise<UsersListResponseDto> {
    return this.userService.findActiveUsers(filters);
  }

  @ApiDelete()
  async delete(@AuthorizedUserData('id') userId: string): Promise<string> {
    await this.userService.softDelete(userId);

    return 'OK';
  }

  @ApiUpdate()
  async update(
    @Body() dto: UserUpdateDto,
    @AuthorizedUserData('id') userId: string,
  ): Promise<UserResponse> {
    return await this.userService.update(userId, dto);
  }

  @ApiUpdatePassword()
  async updatePassword(
    @Body() dto: UserUpdatePasswordDto,
    @AuthorizedUserData('id') userId: string,
  ): Promise<UserResponse> {
    return await this.userService.updatePassword(userId, dto);
  }

  @ApiMe()
  me(@AuthorizedUserData() user: AuthorizedUser): Promise<UserResponse> {
    return this.userService.findMe(user);
  }

  @ApiAvatarUpload()
  async avatarUpload(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new FileTypeValidator({ fileType: /^image\/(jpeg|png)$/ }),
        ],
      }),
    )
    file: IUploadedMulterFile,
    @AuthorizedUserData('id') userId: string,
  ): Promise<UserUploadAvatarResponse> {
    return await this.userService.avatarUpload(file, userId);
  }

  @ApiAvatarDelete()
  async avatarDelete(
    @Param('avatarId') avatarId: string,
    @AuthorizedUserData('id') userId: string,
  ): Promise<string> {
    await this.userService.avatarSoftDelete(avatarId, userId);

    return 'OK';
  }

  @ApiAvatarRestore()
  async avatarRestore(
    @Param('avatarId') avatarId: string,
    @AuthorizedUserData('id') userId: string,
  ): Promise<UserUploadAvatarResponse> {
    return await this.userService.avatarRestore(avatarId, userId);
  }

  @ApiAvatarFindAll()
  async avatarFindAll(
    @Query() filters: UserAvatarFilters,
    @Param('userId') userId: string,
    @AuthorizedUserData('id') currentUserId: string,
  ): Promise<UserUploadAvatarResponse[]> {
    return await this.userService.avatarFindAll({
      userId,
      currentUserId,
      filters,
    });
  }

  @ApiBalanceTransfer()
  async balanceTransfer(
    @Body() dto: UserBalanceTransferDto,
    @AuthorizedUserData('id') userId: string,
    @IdempotencyKey(new ParseUUIDPipe()) idempotencyKey: string,
  ): Promise<IBalanceTransferResponse> {
    return this.userService.balanceTransfer(dto, userId, idempotencyKey);
  }

  @ApiBalanceTransferHistory()
  async balanceTransferHistory(
    @Query() filters: UserBalanceTransferHistoryFiltersDto,
    @AuthorizedUserData('id') userId: string,
  ): Promise<UserBalanceTransferHistoryListResponseDto> {
    return await this.userService.balanceTransferHistory(filters, userId);
  }
}

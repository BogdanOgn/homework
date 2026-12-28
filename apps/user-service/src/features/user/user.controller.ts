import { Body, Controller, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthorizedUserData } from '@auth/decorators/authorized-user-data.decorator.js';
import { NonEmptyPatchPipe } from '@common/pipes/non-empty-patch.pipe.js';
import { UserService } from './user.service.js';
import {
  ApiMe,
  ApiFindAll,
  ApiDelete,
  ApiUpdate,
  ApiFindActiveUsers,
  ApiUpdatePassword,
} from './decorators/api-user.decorator.js';
import { UsersFiltersDto } from './dto/users-filters.dto.js';
import type { AuthorizedUser, UserResponse } from './types/user.types.js';
import { UserUpdateDto } from './dto/user-update.dto.js';
import { UsersListResponseDto } from './dto/users-list-response.dto.js';
import { UserActiveFiltersDto } from './dto/user-active-filters.dto.js';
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
    @Body(NonEmptyPatchPipe) dto: UserUpdateDto,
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
}

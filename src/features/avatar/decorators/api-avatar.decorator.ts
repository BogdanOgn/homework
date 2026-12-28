import {
  applyDecorators,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AccessTokenAuthorization } from '@auth/decorators/authorization.decorator.js';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_AVATAR_SIZE } from '../constants/avatar.constant.js';
import { UploadAvatarResponseDto } from '../dto/upload-avatar-response.dto.js';
import { UploadAvatarDto } from '../dto/upload-avatar.dto.js';

export const ApiAvatarUpload = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(),
    ApiOperation({
      summary: 'Upload user avatar',
    }),
    ApiUnauthorizedResponse({ description: 'Unauthorized' }),
    ApiUnprocessableEntityResponse({
      description: 'Image upload limit exceeded',
    }),
    ApiBadGatewayResponse({ description: 'The file could not be uploaded' }),
    ApiCreatedResponse({ type: UploadAvatarResponseDto }),
    UseInterceptors(
      FileInterceptor('file', { limits: { fileSize: MAX_AVATAR_SIZE + 1 } }),
    ),
    ApiConsumes('multipart/form-data'),
    ApiBody({
      type: UploadAvatarDto,
    }),
    ApiBearerAuth(),
    Throttle({ default: { limit: 3, ttl: 60000 } }),
    Post('/avatar'),
    HttpCode(HttpStatus.CREATED),
  );
};

export const ApiAvatarDelete = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(),
    ApiOperation({
      summary: 'Soft delete user avatar',
    }),
    ApiUnauthorizedResponse({ description: 'Unauthorized' }),
    ApiOkResponse({
      description: 'Avatar soft deleted',
      schema: { type: 'string', example: 'OK' },
    }),
    ApiBearerAuth(),
    Delete('/avatar/:avatarId'),
    HttpCode(HttpStatus.OK),
  );
};

export const ApiAvatarRestore = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(),
    ApiOperation({
      summary: 'Restore user avatar',
    }),
    ApiUnauthorizedResponse({ description: 'Unauthorized' }),
    ApiUnprocessableEntityResponse({
      description: 'Image upload limit exceeded',
    }),
    ApiNotFoundResponse({
      description: 'Deleted image not found',
    }),
    ApiOkResponse({
      description: 'Avatar restored',
      type: UploadAvatarResponseDto,
    }),
    ApiBearerAuth(),
    Patch('/avatar/:avatarId'),
    HttpCode(HttpStatus.OK),
  );
};

export const ApiAvatarFindAll = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(),
    ApiOperation({
      summary: 'Get all user avatars',
    }),
    ApiOkResponse({
      type: UploadAvatarResponseDto,
      isArray: true,
    }),
    ApiBearerAuth(),
    Get(':userId/avatars'),
    HttpCode(HttpStatus.OK),
  );
};

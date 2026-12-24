import {
  applyDecorators,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { AccessTokenAuthorization } from '@auth/decorators/authorization.decorator.js';
import { UserResponseDto } from '@features/user/dto/user-response.dto.js';
import { UsersListResponseDto } from '../dto/users-list-response.dto.js';
import { UserUpdateDto } from '../dto/user-update.dto.js';

export const ApiMe = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(),
    ApiOperation({
      summary: 'Get current user',
    }),
    ApiOkResponse({ type: UserResponseDto }),
    ApiUnauthorizedResponse({ description: 'User not found' }),
    ApiBearerAuth(),
    Throttle({ default: { limit: 10, ttl: 60000 } }),
    Get('me'),
    HttpCode(HttpStatus.OK),
  );
};

export const ApiFindAll = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(),
    ApiOperation({
      summary: 'Get users list',
    }),
    ApiUnauthorizedResponse({ description: 'Unauthorized' }),
    ApiOkResponse({ type: UsersListResponseDto }),
    ApiBearerAuth(),
    SkipThrottle(),
    Get('users'),
    HttpCode(HttpStatus.OK),
  );
};

export const ApiDelete = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(),
    ApiOperation({
      summary: 'Soft delete user',
    }),
    ApiUnauthorizedResponse({ description: 'Unauthorized' }),
    ApiForbiddenResponse({ description: 'Forbidden access' }),
    ApiOkResponse({
      description: 'User soft deleted',
      schema: { type: 'string', example: 'OK' },
    }),
    ApiBearerAuth(),
    SkipThrottle(),
    Delete(),
    HttpCode(HttpStatus.OK),
  );
};

export const ApiUpdate = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(),
    ApiOperation({
      summary: 'Update user',
    }),
    ApiExtraModels(UserUpdateDto),
    ApiBody({
      schema: {
        type: 'object',
        minProperties: 1,
        allOf: [{ $ref: getSchemaPath(UserUpdateDto) }],
      },
    }),
    ApiBadRequestResponse({ description: 'Empty or invalid profile update' }),
    ApiUnauthorizedResponse({ description: 'Unauthorized' }),
    ApiForbiddenResponse({ description: 'Forbidden access' }),
    ApiOkResponse({ type: UserResponseDto }),
    ApiBearerAuth(),
    Throttle({ default: { limit: 10, ttl: 60000 } }),
    Patch(),
    HttpCode(HttpStatus.OK),
  );
};

export const ApiUpdatePassword = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(),
    ApiOperation({
      summary: 'Update user password',
    }),
    ApiUnauthorizedResponse({ description: 'Unauthorized' }),
    ApiForbiddenResponse({ description: 'Forbidden access' }),
    ApiNotFoundResponse({ description: 'User not found' }),
    ApiBadRequestResponse({
      description: 'Invalid request',
      content: {
        'application/json': {
          examples: {
            identicalPasswords: {
              summary: 'identical passwords',
              value: {
                statusCode: 400,
                message: 'The new password must be different from the old one',
                error: 'Bad Request',
              },
            },
            passwordDoesNotMatch: {
              summary: 'wrong old password',
              value: {
                statusCode: 400,
                message: 'The password does not match',
                error: 'Bad Request',
              },
            },
          },
        },
      },
    }),
    ApiOkResponse({ type: UserResponseDto }),
    ApiBearerAuth(),
    Throttle({ default: { limit: 10, ttl: 60000 } }),
    Patch('/password'),
    HttpCode(HttpStatus.OK),
  );
};

export const ApiFindActiveUsers = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(),
    ApiOperation({
      summary: 'Get all active users',
    }),
    ApiUnauthorizedResponse({ description: 'Unauthorized' }),
    ApiBearerAuth(),
    ApiOkResponse({
      type: UsersListResponseDto,
    }),
    Get('/active'),
    HttpCode(HttpStatus.OK),
  );
};

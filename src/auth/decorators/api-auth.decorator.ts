import { applyDecorators, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { AuthResponseDto } from '../dto/auth.dto.js';
import { RefreshTokenAuthorization } from './authorization.decorator.js';

export const ApiRegister = (): MethodDecorator => {
  return applyDecorators(
    ApiOperation({ summary: 'Register new user' }),
    ApiCreatedResponse({ type: AuthResponseDto }),
    ApiBadRequestResponse({ description: 'Incorrect credentials' }),
    ApiConflictResponse({
      description: 'Conflict request',
      content: {
        'application/json': {
          examples: {
            emailAlredyExist: {
              summary: 'Passed email already exist',
              value: {
                statusCode: 409,
                message: 'User with this email already existing',
                error: 'Conflict',
              },
            },
            usernameAlredyExist: {
              summary: 'Passed username already exists',
              value: {
                statusCode: 409,
                message: 'User with this username already existing',
                error: 'Conflict',
              },
            },
          },
        },
      },
    }),
    Throttle({ default: { limit: 3, ttl: 60000 } }),
    Post('register'),
    HttpCode(HttpStatus.CREATED),
  );
};

export const ApiLogin = (): MethodDecorator => {
  return applyDecorators(
    ApiOperation({
      summary: 'Login user',
    }),
    ApiOkResponse({ type: AuthResponseDto }),
    ApiBadRequestResponse({ description: 'Enter your login' }),
    ApiUnauthorizedResponse({ description: 'Incorrect credentials' }),
    Throttle({ default: { limit: 3, ttl: 60000 } }),
    Post('login'),
    HttpCode(HttpStatus.OK),
  );
};
export const ApiLogout = (): MethodDecorator => {
  return applyDecorators(
    RefreshTokenAuthorization(),
    ApiOperation({
      summary: 'Logout user',
    }),
    ApiOkResponse({ description: 'OK' }),
    SkipThrottle(),
    Post('logout'),
    HttpCode(HttpStatus.OK),
  );
};
export const ApiLogoutAll = (): MethodDecorator => {
  return applyDecorators(
    RefreshTokenAuthorization(),
    ApiOperation({
      summary: 'Logout all user accounts',
    }),
    ApiOkResponse({ description: 'OK' }),
    SkipThrottle(),
    Post('logout-all'),
    HttpCode(HttpStatus.OK),
  );
};
export const ApiRefresh = (): MethodDecorator => {
  return applyDecorators(
    RefreshTokenAuthorization(),
    ApiOperation({
      summary: 'Get new tokens by refresh token',
    }),
    ApiOkResponse({ type: AuthResponseDto }),
    ApiUnauthorizedResponse({ description: 'Invalid refresh token' }),
    ApiCookieAuth(),
    Throttle({ default: { limit: 5, ttl: 60000 } }),
    Post('refresh'),
    HttpCode(HttpStatus.OK),
  );
};

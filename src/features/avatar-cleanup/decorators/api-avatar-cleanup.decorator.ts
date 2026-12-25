import { AccessTokenAuthorization } from '@auth/decorators/authorization.decorator.js';
import { Role } from '@generated/prisma/enums.js';
import { applyDecorators, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

export const ApiAvatarCleanup = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(Role.ADMIN),
    ApiOperation({
      summary: 'Clear deleted user avatars',
    }),
    ApiAcceptedResponse({
      description: 'Avatar cleanup job added to the queue',
    }),
    ApiUnauthorizedResponse({ description: 'Unauthorized' }),
    ApiForbiddenResponse({ description: 'Forbidden' }),
    ApiBearerAuth(),
    Throttle({ default: { limit: 10, ttl: 60000 } }),
    Post(),
    HttpCode(HttpStatus.ACCEPTED),
  );
};

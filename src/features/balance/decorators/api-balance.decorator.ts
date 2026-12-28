import {
  applyDecorators,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AccessTokenAuthorization } from '@auth/decorators/authorization.decorator.js';
import { BalanceTransferResponseDto } from '../dto/balance-transfer-response.dto.js';
import { BalanceTransferHistoryListResponseDto } from '../dto/balance-transfer-history-list-response.dto.js';

export const ApiBalanceTransfer = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(),
    ApiOperation({
      summary: 'Transfer user balance',
    }),
    ApiHeader({
      name: 'idempotency-key',
      description: 'Unique idempotency key for balance transfers',
      required: true,
      example: '4f154fc0-3194-4793-a411-1fa3111b8e81',
    }),
    ApiUnauthorizedResponse({ description: 'Unauthorized' }),
    ApiBadRequestResponse({
      description: 'Invalid request',
      content: {
        'application/json': {
          examples: {
            idempotencyKeyMissing: {
              summary: 'The Idempotency-Key was not passed',
              value: {
                statusCode: 400,
                message: 'Idempotency key is required',
                error: 'Bad Request',
              },
            },
            selfTransfer: {
              summary: 'Translation to yourself',
              value: {
                statusCode: 400,
                message: 'Unable to transfer funds to yourself',
                error: 'Bad Request',
              },
            },
            notEnoughBalance: {
              summary: 'Insufficient funds',
              value: {
                statusCode: 400,
                message: 'Not enough balance',
                error: 'Bad Request',
              },
            },
          },
        },
      },
    }),
    ApiNotFoundResponse({
      description: 'Not Found',
      content: {
        'application/json': {
          examples: {
            senderUserNotFound: {
              summary: 'Sender User not found',
              value: {
                statusCode: 404,
                message: 'Sender User not found',
                error: 'Not Found',
              },
            },
            recipientUserNotFound: {
              summary: 'Recipient User not found',
              value: {
                statusCode: 404,
                message: 'Recipient User not found',
                error: 'Not Found',
              },
            },
          },
        },
      },
    }),
    ApiConflictResponse({
      description: 'The transaction is currently not possible',
    }),
    ApiBearerAuth(),
    ApiOkResponse({
      type: BalanceTransferResponseDto,
    }),
    Post('balance/transfer'),
    HttpCode(HttpStatus.OK),
  );
};

export const ApiBalanceTransferHistory = (): MethodDecorator => {
  return applyDecorators(
    AccessTokenAuthorization(),
    ApiOperation({
      summary: 'User Transfer balance history',
    }),
    ApiUnauthorizedResponse({ description: 'Unauthorized' }),
    ApiBearerAuth(),
    ApiOkResponse({
      type: BalanceTransferHistoryListResponseDto,
    }),
    Get('balance/history'),
    HttpCode(HttpStatus.OK),
  );
};

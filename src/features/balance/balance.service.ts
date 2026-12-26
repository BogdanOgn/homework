import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { UserCacheService } from '@features/user/user-cache.service.js';
import { BalanceTransferDto } from './dto/balance-transfer.dto.js';
import { IBalanceTransferResponse } from './types/balance.types.js';
import { BalanceTransferHistoryFiltersDto } from './dto/balance-transfer-history-filters.dto.js';
import { BalanceTransferHistoryListResponseDto } from './dto/balance-transfer-history-list-response.dto.js';
import { BalanceRepository } from './balance.repository.js';
import { UserService } from '@features/user/user.service.js';

@Injectable()
export class BalanceService {
  private readonly logger = new Logger(BalanceService.name);

  constructor(
    private readonly userCache: UserCacheService,
    private readonly balanceRepository: BalanceRepository,
    private readonly userService: UserService,
  ) {}

  async balanceTransfer(
    transferDto: BalanceTransferDto,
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

    const [senderUser, recipientUser] = await Promise.all([
      this.userService.findById(userId),
      this.userService.findById(recipientId),
    ]);

    if (!senderUser) {
      throw new NotFoundException('Sender User not found');
    }

    if (!recipientUser) {
      throw new NotFoundException('Recipient User not found');
    }

    const transfer = await this.balanceRepository.balanceTransfer(
      userId,
      recipientId,
      balance,
      idempotencyKey,
    );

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

    if (transfer.isReplay) {
      return transfer.response;
    }

    await this.userCache.invalidate(userId, recipientId);

    this.logger.log(
      { userId, recipient: recipientId },
      '[Balance Transfer]: Transfer balance',
    );

    return transfer.response;
  }

  async balanceTransferHistory(
    filters: BalanceTransferHistoryFiltersDto,
    userId: string,
  ): Promise<BalanceTransferHistoryListResponseDto> {
    return await this.balanceRepository.getBalanceTransferHistory(
      filters,
      userId,
    );
  }
}

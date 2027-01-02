import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { UserCacheService } from '@features/user/user-cache.service.js';
import { OutboxService } from '@features/outbox/outbox.service.js';
import { BalanceTransferDto } from './dto/balance-transfer.dto.js';
import { IBalanceTransferResponse } from './types/balance.types.js';
import { BalanceTransferHistoryFiltersDto } from './dto/balance-transfer-history-filters.dto.js';
import { BalanceTransferHistoryListResponseDto } from './dto/balance-transfer-history-list-response.dto.js';
import { BalanceRepository } from './balance.repository.js';

@Injectable()
export class BalanceService {
  private readonly logger = new Logger(BalanceService.name);

  constructor(
    private readonly userCache: UserCacheService,
    private readonly balanceRepository: BalanceRepository,
    private readonly outbox: OutboxService,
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

    this.outbox.notify();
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

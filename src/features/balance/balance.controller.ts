import { Body, Controller, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BalanceTransferDto } from './dto/balance-transfer.dto.js';
import {
  ApiBalanceTransfer,
  ApiBalanceTransferHistory,
} from './decorators/api-balance.decorator.js';
import { IdempotencyKey } from '@common/decorators/idempotency-key.decorator.js';
import { AuthorizedUserData } from '@auth/decorators/authorized-user-data.decorator.js';
import { BalanceTransferHistoryFiltersDto } from './dto/balance-transfer-history-filters.dto.js';
import { BalanceTransferHistoryListResponseDto } from './dto/balance-transfer-history-list-response.dto.js';
import { IBalanceTransferResponse } from './types/balance.types.js';
import { BalanceService } from './balance.service.js';

@ApiTags('Balance')
@Controller('user')
export class BalanceController {
  constructor(private readonly balanceService: BalanceService) {}

  @ApiBalanceTransfer()
  async balanceTransfer(
    @Body() dto: BalanceTransferDto,
    @AuthorizedUserData('id') userId: string,
    @IdempotencyKey(new ParseUUIDPipe()) idempotencyKey: string,
  ): Promise<IBalanceTransferResponse> {
    return this.balanceService.balanceTransfer(dto, userId, idempotencyKey);
  }

  @ApiBalanceTransferHistory()
  async balanceTransferHistory(
    @Query() filters: BalanceTransferHistoryFiltersDto,
    @AuthorizedUserData('id') userId: string,
  ): Promise<BalanceTransferHistoryListResponseDto> {
    return await this.balanceService.balanceTransferHistory(filters, userId);
  }
}

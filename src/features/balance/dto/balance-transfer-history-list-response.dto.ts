import { ApiProperty } from '@nestjs/swagger';
import { BalanceTransferHistoryResponseDto } from './balance-transfer-history-response.dto.js';
import { BalanceTransferHistoryResponse } from '../types/balance.types.js';

export class BalanceTransferHistoryListResponseDto {
  @ApiProperty({
    description: 'history page',
    type: [BalanceTransferHistoryResponseDto],
  })
  history!: BalanceTransferHistoryResponse[];

  @ApiProperty({
    description: 'Total transfers matching the filters',
    example: 42,
  })
  total!: number;

  @ApiProperty({
    description: 'page size',
    example: 10,
  })
  pageSize!: number;

  @ApiProperty({
    description: 'current page',
    example: 1,
  })
  page!: number;

  @ApiProperty({
    description: 'total pages count',
    example: 5,
  })
  pages!: number;
}

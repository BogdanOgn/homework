import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  NotContains,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SORT_ORDER } from '@common/enums/sort-order.enum.js';
import { SORT_BY_BALANCE_TRANSFERS } from '@common/enums/sort-by.enum.js';
import { BALANCE_PATTERN } from '../constants/balance.constant.js';

export class BalanceTransferHistoryFiltersDto {
  @ApiPropertyOptional({
    description: 'Search user by login',
    default: 'user',
  })
  @IsOptional()
  @IsString()
  @NotContains('\u0000')
  search?: string;

  @ApiPropertyOptional({
    description: 'Balance transfer sort order',
    default: SORT_ORDER.ASC,
    enum: SORT_ORDER,
  })
  @IsOptional()
  @IsEnum(SORT_ORDER)
  sortOrder?: SORT_ORDER;

  @ApiPropertyOptional({
    description: 'Balance transfer sort by',
    default: SORT_BY_BALANCE_TRANSFERS.CREATED_AT,
    enum: SORT_BY_BALANCE_TRANSFERS,
  })
  @IsOptional()
  @IsEnum(SORT_BY_BALANCE_TRANSFERS)
  sortBy?: SORT_BY_BALANCE_TRANSFERS;

  @ApiPropertyOptional({
    description: 'Min balance transfer ',
    default: 1,
  })
  @IsOptional()
  @IsString()
  @Matches(BALANCE_PATTERN, {
    message: 'min Balance must be positive with up to 2 decimal places',
  })
  minBalance?: string;

  @ApiPropertyOptional({
    description: 'Max balance transfer ',
    default: 100,
  })
  @IsOptional()
  @IsString()
  @Matches(BALANCE_PATTERN, {
    message: 'max Balance must be positive with up to 2 decimal places',
  })
  maxBalance?: string;

  @ApiPropertyOptional({
    description: 'Current page',
    default: 1,
  })
  @Type(() => Number)
  @IsOptional()
  @Min(1)
  @IsInt()
  @Max(1000)
  page?: number;

  @ApiPropertyOptional({
    description: 'Page size',
    default: 10,
  })
  @Type(() => Number)
  @IsOptional()
  @Min(1)
  @IsInt()
  @Max(1000)
  pageSize?: number;
}

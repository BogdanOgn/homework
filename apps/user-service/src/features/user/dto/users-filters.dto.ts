import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  NotContains,
} from 'class-validator';
import { SORT_ORDER } from '@common/enums/sort-order.enum.js';
import { SORT_BY_USERS } from '@common/enums/sort-by.enum.js';

export class UsersFiltersDto {
  @ApiPropertyOptional({
    description: 'search user by login',
    default: 'user',
  })
  @IsOptional()
  @IsString()
  @NotContains('\u0000')
  search?: string;

  @ApiPropertyOptional({
    description: 'user sort order',
    default: SORT_ORDER.ASC,
    enum: SORT_ORDER,
  })
  @IsOptional()
  @IsEnum(SORT_ORDER)
  sortOrder?: SORT_ORDER;

  @ApiPropertyOptional({
    description: 'user sort by',
    default: SORT_BY_USERS.LOGIN,
    enum: SORT_BY_USERS,
  })
  @IsOptional()
  @IsEnum(SORT_BY_USERS)
  sortBy?: SORT_BY_USERS;

  @ApiPropertyOptional({
    description: 'current page',
    default: 1,
  })
  @Type(() => Number)
  @IsOptional()
  @Min(1)
  @IsInt()
  @Max(1000)
  page?: number;

  @ApiPropertyOptional({
    description: 'page size',
    default: 10,
  })
  @Type(() => Number)
  @IsOptional()
  @Min(1)
  @IsInt()
  @Max(1000)
  pageSize?: number;
}

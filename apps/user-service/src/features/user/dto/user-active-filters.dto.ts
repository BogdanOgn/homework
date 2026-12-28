import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class UserActiveFiltersDto {
  @ApiPropertyOptional({
    description: 'User min age',
    default: 18,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Max(100)
  @Min(18)
  minAge?: number;

  @ApiPropertyOptional({ description: 'User max age', default: 34 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Max(100)
  @Min(18)
  maxAge?: number;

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

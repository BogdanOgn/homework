import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class UserUpdateDto {
  @ApiPropertyOptional({
    description: 'user login for update',
    default: 'user',
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsString()
  login?: string;

  @ApiPropertyOptional({
    description: 'user email for update',
    default: 'user@gmail.com',
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({
    description: 'user about description for update',
    default:
      'Lorem ipsum dolor sit amet consectetur adipisicing elit. Illo, voluptas reprehenderit assumenda quidem labore deserunt!',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  aboutDescription?: string;

  @ApiPropertyOptional({
    description: 'user password for update',
    default: 'user123',
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsString()
  password?: string;

  @ApiPropertyOptional({
    description: 'user age for update',
    default: 18,
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsInt()
  @Min(18)
  @Max(100)
  age?: number;
}

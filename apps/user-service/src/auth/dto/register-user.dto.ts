import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class RegisterUserDto {
  @ApiProperty({
    default: 'user',
    description: 'user login for register account',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsNotEmpty()
  @IsString()
  @MaxLength(30)
  @MinLength(2)
  login!: string;

  @ApiProperty({
    default: 'user@gmail.com',
    description: 'user email for register account',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email!: string;

  @ApiProperty({
    default: 'user123',
    description: 'user password for register account',
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(128)
  @MinLength(3)
  password!: string;

  @ApiProperty({
    default: 18,
    description: 'user age for register account',
    minimum: 18,
    maximum: 100,
  })
  @IsInt()
  @Min(18)
  @Max(100)
  age!: number;

  @ApiPropertyOptional({
    default:
      'Lorem ipsum dolor sit amet consectetur adipisicing elit. Illo, voluptas reprehenderit assumenda quidem labore deserunt!',
    description: 'user optional description for register account',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim().length === 0 ? null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  aboutDescription?: string | null;
}

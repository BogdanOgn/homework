import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginUserDto {
  @ApiProperty({
    default: 'user',
    description: 'user login for login into account',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  @MinLength(2)
  login!: string;

  @ApiProperty({
    default: 'user123',
    description: 'user password for login into account',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  @MinLength(3)
  password!: string;
}

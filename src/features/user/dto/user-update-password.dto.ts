import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class UserUpdatePasswordDto {
  @ApiProperty({
    default: 'user123',
    description: 'user new password',
  })
  @IsString()
  @MaxLength(128)
  @MinLength(3)
  oldPassword!: string;

  @ApiProperty({
    default: 'user1234',
    description: 'user new password',
  })
  @IsString()
  @MaxLength(128)
  @MinLength(3)
  newPassword!: string;
}

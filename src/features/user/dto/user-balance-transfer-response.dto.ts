import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class UserBalanceTransferResponseDto {
  @ApiProperty({
    description: 'Old sender user balance',
    example: '150.00',
  })
  @IsString()
  oldBalance!: string;

  @ApiProperty({
    description: 'New sender user balance',
    example: '99.55',
  })
  @IsString()
  newBalance!: string;

  @ApiProperty({
    description: 'Sender user login',
    example: 'user',
  })
  @IsString()
  senderLogin!: string;

  @ApiProperty({
    description: 'Recipient user login',
    example: 'user5',
  })
  @IsString()
  recipientLogin!: string;
}

import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsUUID, Matches } from 'class-validator';
import { BALANCE_PATTERN } from '../constants/balance.constant.js';

export class BalanceTransferDto {
  @ApiProperty({
    description:
      'Transfer amount as a positive decimal string with up to 2 decimal places',
    example: '50.45',
    pattern: BALANCE_PATTERN.source,
  })
  @IsString()
  @Matches(BALANCE_PATTERN, {
    message: 'Amount must be positive with up to 2 decimal places',
  })
  balance!: string;

  @ApiProperty({
    description: 'Recipient user id',
    example: '5f684331-94be-4f0c-b439-aa7eea539f64',
  })
  @IsUUID()
  @IsNotEmpty()
  recipientId!: string;
}

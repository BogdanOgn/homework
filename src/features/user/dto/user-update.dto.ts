import { OmitType, PartialType } from '@nestjs/swagger';
import { RegisterUserDto } from '@auth/dto/register-user.dto.js';

export class UserUpdateDto extends PartialType(
  OmitType(RegisterUserDto, ['password'] as const),
  { skipNullProperties: false },
) {}

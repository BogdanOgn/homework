import { PickType } from '@nestjs/swagger';
import { RegisterUserDto } from './register-user.dto.js';

export class LoginUserDto extends PickType(RegisterUserDto, [
  'login',
  'password',
] as const) {}

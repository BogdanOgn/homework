import { BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

export const bcryptHash = async (value: string): Promise<string> => {
  if (Buffer.byteLength(value, 'utf8') > 72) {
    throw new BadRequestException('Password must not exceed 72 bytes');
  }
  return await bcrypt.hash(value, 10);
};

export const bcryptCompare = async (
  value: string,
  hashedValue: string,
): Promise<boolean> => {
  if (Buffer.byteLength(value, 'utf8') > 72) {
    return false;
  }
  return await bcrypt.compare(value, hashedValue);
};

import * as bcrypt from 'bcrypt';

export const bcryptHash = async (value: string) => await bcrypt.hash(value, 10);

export const bcryptCompare = async (value: string, hashedValue: string) =>
  await bcrypt.compare(value, hashedValue);

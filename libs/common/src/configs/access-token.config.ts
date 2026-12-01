import { registerAs } from '@nestjs/config';
import { accessTokenEnvSchema } from './env.schema.js';

export const accessTokenConfig = registerAs('accessToken', () => {
  const env = accessTokenEnvSchema.parse(process.env);
  return { accessSecret: env.JWT_ACCESS_SECRET };
});

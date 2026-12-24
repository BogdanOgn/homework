import { registerAs } from '@nestjs/config';
import { JWTEnvShecma } from './env.schema.js';

export const JWTConfig = registerAs('jwt', () => {
  const env = JWTEnvShecma.parse(process.env);
  return {
    accessSecret: env.JWT_ACCESS_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    accessTTL: env.JWT_ACCESS_TOKEN_TTL,
    refreshTTL: env.JWT_REFRESH_TOKEN_TTL,
  };
});

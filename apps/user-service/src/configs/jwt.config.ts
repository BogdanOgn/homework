import { registerAs } from '@nestjs/config';
import { jwtEnvSchema } from './env.schema.js';

export const JWTConfig = registerAs('jwt', () => {
  const env = jwtEnvSchema.parse(process.env);
  return {
    refreshSecret: env.JWT_REFRESH_SECRET,
    accessTTL: env.JWT_ACCESS_TOKEN_TTL,
    refreshTTL: env.JWT_REFRESH_TOKEN_TTL,
  };
});

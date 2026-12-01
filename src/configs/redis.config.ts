import { registerAs } from '@nestjs/config';
import { redisEnvSchema } from './env.schema.js';

export const redisConfig = registerAs('redis', () => {
  const env = redisEnvSchema.parse(process.env);
  return {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
    password: env.REDIS_PASSWORD,
  };
});

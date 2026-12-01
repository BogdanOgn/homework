import { registerAs } from '@nestjs/config';
import { postgresEnvSchema } from './env.schema.js';

export const postgresConfig = registerAs('postgres', () => {
  const env = postgresEnvSchema.parse(process.env);
  return {
    url: env.POSTGRES_DATABASE_URL,
  };
});

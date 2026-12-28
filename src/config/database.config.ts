import { registerAs } from '@nestjs/config';
import { databaseEnvSchema } from './env.schema.js';

export const databaseConfig = registerAs('database', () => {
  const env = databaseEnvSchema.parse(process.env);
  return {
    url: env.DATABASE_URL,
  };
});

import { registerAs } from '@nestjs/config';
import { databaseEnvSchema } from './env.schema.js';

export const databaseConfig = registerAs('database', () => ({
  url: databaseEnvSchema.parse(process.env).DATABASE_URL,
}));

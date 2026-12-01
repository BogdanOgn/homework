import { registerAs } from '@nestjs/config';
import { mongoEnvSchema } from './env.schema.js';

export const mongoConfig = registerAs('mongo', () => {
  const env = mongoEnvSchema.parse(process.env);
  return {
    uri: env.MONGO_DATABASE_URI,
    user: env.MONGO_USER,
    password: env.MONGO_PASSWORD,
  };
});

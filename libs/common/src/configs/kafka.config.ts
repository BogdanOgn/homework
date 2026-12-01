import { registerAs } from '@nestjs/config';
import { kafkaEnvSchema } from './env.schema.js';

export const kafkaConfig = registerAs('kafka', () => {
  const env = kafkaEnvSchema.parse(process.env);
  return { brokers: [env.KAFKA_BROKER] };
});

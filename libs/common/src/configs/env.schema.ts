import { z } from 'zod';

export const accessTokenEnvSchema = z.object({
  JWT_ACCESS_SECRET: z.string().trim().min(1),
});

export const kafkaEnvSchema = z.object({
  KAFKA_BROKER: z.string().trim().min(1).default('localhost:9092'),
});

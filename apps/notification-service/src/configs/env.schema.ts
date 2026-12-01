import { accessTokenEnvSchema, kafkaEnvSchema } from '@app/common';
import { z } from 'zod';

export const appEnvSchema = z.object({
  NOTIFICATION_SERVICE_PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .default(3001),
});

export const mongoEnvSchema = z.object({
  MONGO_DATABASE_URI: z.url({ protocol: /^mongodb(?:\+srv)?$/ }),
  MONGO_USER: z.string().trim().min(1),
  MONGO_PASSWORD: z.string().min(1),
});

export const envConfig = z.object({
  ...appEnvSchema.shape,
  ...mongoEnvSchema.shape,
  ...accessTokenEnvSchema.shape,
  ...kafkaEnvSchema.shape,
});

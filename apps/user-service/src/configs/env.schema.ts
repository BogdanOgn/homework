import { accessTokenEnvSchema, kafkaEnvSchema } from '@app/common';
import { validateCronExpression } from 'cron';
import type { StringValue } from 'ms';
import { z } from 'zod';

export const appEnvSchema = z.object({
  USER_SERVICE_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  COOKIE_DOMAIN: z.string().trim().min(1),
  NODE_ENV: z.string().trim().min(1),
});

const tokenTtl = z.custom<StringValue>(
  (value) => typeof value === 'string' && /^[1-9]\d*[smhd]$/.test(value),
);

export const jwtEnvSchema = z.object({
  JWT_REFRESH_SECRET: z.string().trim().min(1),
  JWT_ACCESS_TOKEN_TTL: tokenTtl,
  JWT_REFRESH_TOKEN_TTL: tokenTtl,
});

export const postgresEnvSchema = z.object({
  POSTGRES_DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
});

export const redisEnvSchema = z.object({
  REDIS_HOST: z.string().trim().min(1),
  REDIS_PORT: z.coerce.number().int().min(1).max(65535).default(6379),
  REDIS_PASSWORD: z.string().min(1),
});

export const s3EnvSchema = z.object({
  S3_BUCKET_NAME: z.string().trim().min(1),
  S3_ENDPOINT: z.url({ protocol: /^https?$/ }),
  S3_REGION: z.string().trim().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
});

export const avatarCleanupEnvSchema = z.object({
  AVATARS_CRON_EXPRESSION: z
    .string()
    .trim()
    .refine((value) => validateCronExpression(value).valid),
  AVATARS_DELETED_TTL: z.coerce.number().int().positive(),
  AVATARS_DELETE_SIZE: z.coerce.number().int().positive(),
  AVATAR_CLEANUP_MS: z.coerce.number().int().positive(),
  AVATAR_ABORT_SIGNAL_MS: z.coerce.number().int().positive(),
});

export const envConfig = jwtEnvSchema
  .extend({
    ...accessTokenEnvSchema.shape,
    ...appEnvSchema.shape,
    ...kafkaEnvSchema.shape,
    ...postgresEnvSchema.shape,
    ...redisEnvSchema.shape,
    ...s3EnvSchema.shape,
    ...avatarCleanupEnvSchema.shape,
  })
  .refine((env) => env.JWT_ACCESS_SECRET !== env.JWT_REFRESH_SECRET, {
    path: ['JWT_REFRESH_SECRET'],
    message: 'JWT refresh secret must differ from the access secret',
  });

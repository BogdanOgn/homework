import { validateCronExpression } from 'cron';
import { StringValue } from 'ms';
import { z } from 'zod';

export const appEnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  COOKIE_DOMAIN: z.string().trim().min(1),
  NODE_ENV: z.string().trim().min(1),
});

export const databaseEnvSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
});

export const redisEnvSchema = z.object({
  REDIS_HOST: z.string().trim().min(1),
  REDIS_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  REDIS_PASSWORD: z.string().min(1),
});

export const JWTEnvSchema = z.object({
  JWT_ACCESS_SECRET: z.string().trim().min(1),
  JWT_REFRESH_SECRET: z.string().trim().min(1),
  JWT_ACCESS_TOKEN_TTL: z.custom<StringValue>(
    (value) => typeof value === 'string' && /^[1-9]\d*[smhd]$/.test(value),
  ),
  JWT_REFRESH_TOKEN_TTL: z.custom<StringValue>(
    (value) => typeof value === 'string' && /^[1-9]\d*[smhd]$/.test(value),
  ),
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

export const envConfig = z
  .object({
    ...appEnvSchema.shape,
    ...databaseEnvSchema.shape,
    ...redisEnvSchema.shape,
    ...JWTEnvSchema.shape,
    ...s3EnvSchema.shape,
    ...avatarCleanupEnvSchema.shape,
  })
  .refine((env) => env.JWT_ACCESS_SECRET !== env.JWT_REFRESH_SECRET, {
    message: 'Access and refresh secrets must differ',
    path: ['JWT_REFRESH_SECRET'],
  });

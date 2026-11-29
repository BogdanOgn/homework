import { registerAs } from '@nestjs/config';
import { avatarCleanupEnvSchema } from './env.schema.js';

export const avatarCleanupConfig = registerAs('avatar-cleanup', () => ({
  avatarsCronExpression: avatarCleanupEnvSchema.parse(process.env)
    .AVATARS_CRON_EXPRESSION,
  avatarsDeletedTtl: avatarCleanupEnvSchema.parse(process.env)
    .AVATARS_DELETED_TTL,
  avatarsDeleteSize: avatarCleanupEnvSchema.parse(process.env)
    .AVATARS_DELETE_SIZE,
  avatarsCleanupMs: avatarCleanupEnvSchema.parse(process.env).AVATAR_CLEANUP_MS,
  avatarsAbortSignalMs: avatarCleanupEnvSchema.parse(process.env)
    .AVATAR_ABORT_SIGNAL_MS,
}));

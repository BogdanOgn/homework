import { registerAs } from '@nestjs/config';
import { avatarCleanupEnvSchema } from './env.schema.js';

export const avatarCleanupConfig = registerAs('avatar-cleanup', () => {
  const env = avatarCleanupEnvSchema.parse(process.env);
  return {
    avatarsCronExpression: env.AVATARS_CRON_EXPRESSION,
    avatarsDeletedTtl: env.AVATARS_DELETED_TTL,
    avatarsDeleteSize: env.AVATARS_DELETE_SIZE,
    avatarsCleanupMs: env.AVATAR_CLEANUP_MS,
    avatarsAbortSignalMs: env.AVATAR_ABORT_SIGNAL_MS,
  };
});

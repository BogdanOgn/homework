import { registerAs } from '@nestjs/config';
import { appEnvSchema } from './env.schema.js';

export const appConfig = registerAs('notificationApp', () => {
  const env = appEnvSchema.parse(process.env);
  return {
    port: env.NOTIFICATION_SERVICE_PORT,
  };
});

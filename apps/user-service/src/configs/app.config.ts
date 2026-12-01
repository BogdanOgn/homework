import { registerAs } from '@nestjs/config';
import { appEnvSchema } from './env.schema.js';

export const appConfig = registerAs('userApp', () => {
  const env = appEnvSchema.parse(process.env);
  return {
    port: env.USER_SERVICE_PORT,
    cookieDomain: env.COOKIE_DOMAIN,
    nodeEnv: env.NODE_ENV,
  };
});

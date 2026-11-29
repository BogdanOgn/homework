import { registerAs } from '@nestjs/config';
import { appEnvSchema } from './env.schema.js';

export const appConfig = registerAs('app', () => ({
  port: appEnvSchema.parse(process.env).PORT,
  cookieDomain: appEnvSchema.parse(process.env).COOKIE_DOMAIN,
  nodeEnv: appEnvSchema.parse(process.env).NODE_ENV,
}));

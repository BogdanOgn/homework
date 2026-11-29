import { registerAs } from '@nestjs/config';
import { s3EnvSchema } from './env.schema.js';

export const S3Config = registerAs('s3', () => {
  const env = s3EnvSchema.parse(process.env);

  return {
    bucketName: env.S3_BUCKET_NAME,
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
  };
});

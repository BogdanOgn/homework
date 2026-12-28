import * as AWS from '@aws-sdk/client-s3';
import { S3Config } from '@config/s3.config.js';

import { type ConfigType } from '@nestjs/config';

export function getS3Config(config: ConfigType<typeof S3Config>): AWS.S3 {
  return new AWS.S3({
    endpoint: config.endpoint,
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

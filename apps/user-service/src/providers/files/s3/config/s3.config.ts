import { S3Config } from '../../../../configs/s3.config.js';
import * as AWS from '@aws-sdk/client-s3';

import { type ConfigType } from '@nestjs/config';

export function getS3Config(config: ConfigType<typeof S3Config>) {
  return new AWS.S3({
    endpoint: config.endpoint,
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

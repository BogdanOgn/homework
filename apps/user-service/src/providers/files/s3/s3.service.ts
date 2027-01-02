import * as AWS from '@aws-sdk/client-s3';
import {
  Inject,
  Injectable,
  Logger,
  OnApplicationShutdown,
} from '@nestjs/common';

import { IFileService } from '../files.adapter.js';
import { S3Lib } from './constants/do-spaces-service-lib.constant.js';
import { RemoveException } from './exceptions/remove.exception.js';
import { UploadException } from './exceptions/upload.exception.js';
import { UploadFilePayloadDto } from './dto/upload-file-payload.dto.js';
import { UploadFileResultDto } from './dto/upload-file-result.dto.js';
import { RemoveFilePayloadDto } from './dto/remove-file-payload.dto.js';
import { type ConfigType } from '@nestjs/config';
import { RemoveManyFilesPayloadDto } from './dto/remove-many-files-payload.dto.js';
import type { IRemoveManyFilesResult } from './interfaces/remove-many-files-result.interface.js';
import { S3Config } from '@config/s3.config.js';
import { avatarCleanupConfig } from '@config/avatar-cleanup.config.js';

@Injectable()
export class S3Service extends IFileService implements OnApplicationShutdown {
  private readonly logger = new Logger(S3Service.name);
  private readonly bucketName: string;
  private readonly AVATAR_ABORT_SIGNAL_MS: number;

  constructor(
    @Inject(S3Lib) private readonly s3: AWS.S3,
    @Inject(S3Config.KEY) s3Env: ConfigType<typeof S3Config>,
    @Inject(avatarCleanupConfig.KEY)
    avatarCleanupEnv: ConfigType<typeof avatarCleanupConfig>,
  ) {
    super();
    this.bucketName = s3Env.bucketName;
    this.AVATAR_ABORT_SIGNAL_MS = avatarCleanupEnv.avatarsAbortSignalMs;
  }

  async uploadFile(dto: UploadFilePayloadDto): Promise<UploadFileResultDto> {
    const { folder, file, name } = dto;
    const path = `${folder}/${name}`;

    try {
      await this.s3.putObject({
        Bucket: this.bucketName,
        Key: path,
        Body: file.buffer,
        ACL: 'public-read',
        ContentType: file.mimetype,
      });
    } catch (error: unknown) {
      this.logger.error(
        { path, code: error instanceof Error ? error.name : undefined },
        'S3 upload failed',
      );
      throw new UploadException();
    }

    return { path, fileName: name };
  }

  async removeFile({ path }: RemoveFilePayloadDto): Promise<void> {
    try {
      await this.s3.deleteObject({ Bucket: this.bucketName, Key: path });
    } catch (error: unknown) {
      this.logger.error(
        { path, code: error instanceof Error ? error.name : undefined },
        'S3 removal failed',
      );
      throw new RemoveException();
    }
  }

  async removeManyFiles({
    paths,
  }: RemoveManyFilesPayloadDto): Promise<IRemoveManyFilesResult> {
    let result: AWS.DeleteObjectsCommandOutput;
    try {
      result = await this.s3.deleteObjects(
        { Bucket: this.bucketName, Delete: { Objects: paths } },
        { abortSignal: AbortSignal.timeout(this.AVATAR_ABORT_SIGNAL_MS) },
      );
    } catch (error: unknown) {
      this.logger.error(
        {
          count: paths.length,
          code: error instanceof Error ? error.name : undefined,
        },
        'S3 batch removal failed',
      );
      throw new RemoveException();
    }

    const deleted = (result.Deleted ?? [])
      .map(({ Key }) => Key)
      .filter((key) => key !== undefined);
    const failed: string[] = [];

    for (const { Key, Code } of result.Errors ?? []) {
      this.logger.error({ path: Key, code: Code }, 'S3 removal failed');
      if (Key !== undefined) failed.push(Key);
    }

    this.logger.log(
      { deleted: deleted.length, total: paths.length },
      'S3 batch removal completed',
    );
    return { deleted, failed };
  }

  onApplicationShutdown(): void {
    this.s3.destroy();
  }
}

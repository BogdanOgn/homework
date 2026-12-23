import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { avatarCleanupConfig } from '@configs/avatar-cleanup.config.js';
import { S3Config } from '@configs/s3.config.js';
import { generateFileMock } from '../__mocks__/generate-file-mock.js';
import { S3Lib } from './constants/do-spaces-service-lib.constant.js';
import { RemoveException } from './exceptions/remove.exception.js';
import { UploadException } from './exceptions/upload.exception.js';
import { S3Service } from './s3.service.js';

describe('S3Service', () => {
  const s3 = {
    putObject: vi.fn(),
    deleteObject: vi.fn(),
    deleteObjects: vi.fn(),
  };
  const bucketName = 'test-bucket';
  const upload = {
    folder: 'avatars',
    name: 'one.png',
    file: generateFileMock(8),
  };
  const path = 'avatars/one.png';
  const paths = [{ Key: path }, { Key: 'avatars/two.png' }];
  let service: S3Service;

  beforeEach(async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const module = await Test.createTestingModule({
      providers: [
        S3Service,
        { provide: S3Lib, useValue: s3 },
        { provide: S3Config.KEY, useValue: { bucketName } },
        {
          provide: avatarCleanupConfig.KEY,
          useValue: { avatarsAbortSignalMs: 500 },
        },
      ],
    }).compile();
    service = module.get(S3Service);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('uploads the buffer with the original content type and ACL', async () => {
    s3.putObject.mockResolvedValueOnce({});
    await expect(service.uploadFile(upload)).resolves.toEqual({
      path,
      fileName: upload.name,
    });
    expect(s3.putObject).toHaveBeenCalledWith({
      Bucket: bucketName,
      Key: path,
      Body: upload.file.buffer,
      ContentType: upload.file.mimetype,
      ACL: 'public-read',
    });
  });

  it('removes one file by its key', async () => {
    s3.deleteObject.mockResolvedValueOnce({});
    await service.removeFile({ path });
    expect(s3.deleteObject).toHaveBeenCalledWith({
      Bucket: bucketName,
      Key: path,
    });
  });

  it('separates confirmed deletions from per-file errors', async () => {
    const abortSignal = new AbortController().signal;
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValue(abortSignal);
    s3.deleteObjects.mockResolvedValueOnce({
      Deleted: [paths[0]],
      Errors: [{ ...paths[1], Code: 'AccessDenied' }],
    });
    await expect(service.removeManyFiles({ paths })).resolves.toEqual({
      deleted: [path],
      failed: [paths[1].Key],
    });
    expect(timeout).toHaveBeenCalledWith(500);
    expect(s3.deleteObjects).toHaveBeenCalledWith(
      { Bucket: bucketName, Delete: { Objects: paths } },
      { abortSignal },
    );
  });

  it('converts rejected SDK requests to file exceptions', async () => {
    const error = new Error('Internal S3 details');
    s3.putObject.mockRejectedValueOnce(error);
    s3.deleteObject.mockRejectedValueOnce(error);
    s3.deleteObjects.mockRejectedValueOnce(error);
    await expect(service.uploadFile(upload)).rejects.toThrow(
      new UploadException(),
    );
    await expect(service.removeFile({ path })).rejects.toThrow(
      new RemoveException(),
    );
    await expect(service.removeManyFiles({ paths })).rejects.toThrow(
      new RemoveException(),
    );
  });
});

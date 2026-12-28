import { BadRequestException } from '@nestjs/common';

export class UploadException extends BadRequestException {
  constructor() {
    super('Could not upload the file. Try again later.');
  }
}

import { BadRequestException } from '@nestjs/common';

export class RemoveException extends BadRequestException {
  constructor() {
    super('Could not remove the file. Try again later.');
  }
}

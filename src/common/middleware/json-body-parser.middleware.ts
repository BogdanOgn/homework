import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { json, type RequestHandler } from 'express';

const parseJson = json();

export const jsonBodyParser: RequestHandler = (req, res, next) => {
  parseJson(req, res, (error: unknown) => {
    if (
      error instanceof Error &&
      'type' in error &&
      error.type === 'entity.parse.failed'
    ) {
      return next(new BadRequestException('Invalid JSON body'));
    }
    if (
      error instanceof Error &&
      'type' in error &&
      error.type === 'entity.too.large'
    ) {
      return next(new PayloadTooLargeException());
    }

    next(error);
  });
};

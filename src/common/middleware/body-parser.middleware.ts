import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { type RequestHandler } from 'express';

export const withParserErrors =
  (parser: RequestHandler): RequestHandler =>
  (req, res, next) => {
    parser(req, res, (error: unknown) => {
      if (!(error instanceof Error) || !('status' in error)) {
        return next(error);
      }
      if (error.status === 400)
        return next(new BadRequestException('Invalid request body'));
      if (error.status === 413) return next(new PayloadTooLargeException());
      if (error.status === 415)
        return next(new UnsupportedMediaTypeException());

      next(error);
    });
  };

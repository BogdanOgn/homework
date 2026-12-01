import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const message =
      exception instanceof HttpException
        ? exception.message
        : 'Internal server error';

    const detail =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const errors =
      detail &&
      typeof detail === 'object' &&
      'message' in detail &&
      Array.isArray(detail.message)
        ? detail.message.filter(
            (item: unknown): item is string => typeof item === 'string',
          )
        : undefined;

    this.logger.error(message, exception);

    response.status(status).json({
      statusCode: status,
      message,
      errors,
      timeStamp: new Date(),
      path: request.url,
    });
  }
}

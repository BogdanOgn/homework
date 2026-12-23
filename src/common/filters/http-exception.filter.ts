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

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const httpError =
      exception instanceof HttpException ? exception : undefined;
    const status = httpError?.getStatus() ?? HttpStatus.INTERNAL_SERVER_ERROR;
    const message = httpError?.message ?? 'Internal server error';
    const detail = httpError?.getResponse();
    const errors =
      detail &&
      typeof detail === 'object' &&
      'message' in detail &&
      Array.isArray(detail.message)
        ? detail.message.filter(
            (item: unknown): item is string => typeof item === 'string',
          )
        : undefined;

    const logData = { status, method: request.method, path: request.path };

    if (status >= 500) {
      this.logger.error(logData);
    } else {
      this.logger.warn(logData);
    }

    response.status(status).json({
      statusCode: status,
      message,
      errors,
      timeStamp: new Date(),
      path: request.url,
    });
  }
}

import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { RequestHandler } from 'express';

@Injectable()
export class ShutdownService implements OnModuleDestroy {
  private readonly logger = new Logger(ShutdownService.name);
  private stopping = false;
  private readonly requests = new Set<Promise<void>>();
  private readonly tasks: Array<() => Promise<void>> = [];

  readonly middleware: RequestHandler = (req, res, next) => {
    if (req.path === '/health/live') return next();

    if (this.stopping) {
      res.set('Cache-Control', 'no-store').status(503).json({
        statusCode: 503,
        message: 'Service is shutting down',
        timeStamp: new Date(),
        path: req.originalUrl,
      });
      return;
    }

    const request = new Promise<void>((resolve) => {
      res.once('close', () => {
        this.requests.delete(request);
        resolve();
      });
    });
    this.requests.add(request);
    next();
  };

  onDrain(task: () => Promise<void>): void {
    this.tasks.push(task);
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    const pending = this.tasks.map(async (task) => {
      try {
        await task();
      } catch (error: unknown) {
        this.logger.error({ error }, 'Shutdown task failed');
      }
    });
    await Promise.all([...this.requests, ...pending]);
  }
}

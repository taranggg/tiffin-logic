import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { REQUEST_ID_HEADER } from '../middleware/request-id.middleware.js';

/**
 * One error shape for every failure:
 *
 *   { statusCode, error, message, path, timestamp, requestId }
 *
 * `message` keeps Nest's contract (a string, or a string[] from validation),
 * which is what the app already reads. Anything that is not an HttpException
 * — a Supabase outage, a bug — becomes a plain 500 with no internal detail; the
 * real cause goes to the log, tagged with the request id the client received.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const requestId = (req.headers[REQUEST_ID_HEADER] as string | undefined) ?? undefined;

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Something went wrong on our side. Please try again.';
    let error = 'Internal Server Error';
    // Extra machine-readable fields a few errors carry (e.g. which Plus feature is locked).
    let extra: Record<string, unknown> = {};

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      error = exception.name;
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const b = body as { message?: string | string[]; error?: string; feature?: unknown };
        message = b.message ?? exception.message;
        error = b.error ?? exception.name;
        if (typeof b.feature === 'string') extra = { feature: b.feature };
      }
    }

    if (status >= 500) {
      const detail = exception instanceof Error ? (exception.stack ?? exception.message) : String(exception);
      this.logger.error(`${req.method} ${req.originalUrl ?? req.url} → ${status} [${requestId ?? '-'}] ${detail}`);
    }

    if (res.headersSent) return;
    res.status(status).json({
      statusCode: status,
      error,
      message,
      ...extra,
      path: req.originalUrl ?? req.url,
      timestamp: new Date().toISOString(),
      requestId,
    });
  }
}

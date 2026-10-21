import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code: string = 'ERROR',
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ErrorPayload {
  error: { code: string; message: string; details?: Array<{ path: string; message: string }> };
  requestId?: string;
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response<ErrorPayload>,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          message: issue.message,
        })),
      },
      requestId: String(req.id),
    });
    return;
  }

  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      error: { code: err.code, message: err.message },
      requestId: String(req.id),
    });
    return;
  }

  const maybeHttpError = err as { status?: number; statusCode?: number };
  const status = maybeHttpError.status ?? maybeHttpError.statusCode;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    res.status(status).json({
      error: { code: 'BAD_REQUEST', message: 'Invalid request' },
      requestId: String(req.id),
    });
    return;
  }

  req.log?.error({ err }, 'unhandled error');
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    requestId: String(req.id),
  });
}

import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { CSRF_COOKIE } from '../lib/session.js';
import { ApiError } from './errorHandler.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }
  const header = req.headers['x-csrf-token'];
  const cookie = req.cookies?.[CSRF_COOKIE];
  if (typeof header !== 'string' || typeof cookie !== 'string' || header.length === 0 || cookie.length === 0) {
    next(new ApiError(403, 'CSRF token missing', 'CSRF_INVALID'));
    return;
  }
  const a = Buffer.from(header);
  const b = Buffer.from(cookie);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    next(new ApiError(403, 'CSRF token mismatch', 'CSRF_INVALID'));
    return;
  }
  next();
}

import type { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../../config/env';
import { ERROR_CODES } from '../errors';

export interface RateLimiterOptions {
  windowMs?: number;
  limit?: number;
  skipInTest?: boolean;
}

function rateLimitHandler(req: Request, res: Response): void {
  const requestId = req.requestId ?? null;
  res.status(429).json({
    error: {
      code: ERROR_CODES.RATE_LIMITED,
      message: 'Too many requests, please try again later',
      details: null,
    },
    ...(requestId ? { requestId } : {}),
  });
}

export function createGeneralRateLimiter(opts?: RateLimiterOptions) {
  const skipInTest = opts?.skipInTest ?? true;
  return rateLimit({
    windowMs: opts?.windowMs ?? env.RATE_LIMIT_WINDOW_MS,
    limit: opts?.limit ?? env.RATE_LIMIT_MAX,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => skipInTest && env.NODE_ENV === 'test',
    handler: rateLimitHandler,
  });
}

export function createAuthRateLimiter(opts?: RateLimiterOptions) {
  const skipInTest = opts?.skipInTest ?? true;
  return rateLimit({
    windowMs: opts?.windowMs ?? env.AUTH_RATE_LIMIT_WINDOW_MS,
    limit: opts?.limit ?? env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => skipInTest && env.NODE_ENV === 'test',
    handler: rateLimitHandler,
  });
}

export const generalRateLimiter = createGeneralRateLimiter();
export const authRateLimiter = createAuthRateLimiter();


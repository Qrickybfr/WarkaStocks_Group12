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

export function createResetRequestIpLimiter(opts?: RateLimiterOptions) {
  const skipInTest = opts?.skipInTest ?? true;
  return rateLimit({
    windowMs: opts?.windowMs ?? 60 * 60 * 1000,
    limit: opts?.limit ?? 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => skipInTest && env.NODE_ENV === 'test',
    handler: rateLimitHandler,
  });
}

export function createResetRequestEmailLimiter(opts?: RateLimiterOptions) {
  const skipInTest = opts?.skipInTest ?? true;
  return rateLimit({
    windowMs: opts?.windowMs ?? 60 * 60 * 1000,
    limit: opts?.limit ?? 3,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => {
      const email =
        typeof (req.body as { email?: unknown })?.email === 'string'
          ? (req.body as { email: string }).email.toLowerCase().trim()
          : '';
      return `reset-email:${email || 'unknown'}`;
    },
    skip: () => skipInTest && env.NODE_ENV === 'test',
    handler: rateLimitHandler,
  });
}

export const resetRequestIpLimiter = createResetRequestIpLimiter();
export const resetRequestEmailLimiter = createResetRequestEmailLimiter();

export function createChatThreadLimiter(opts?: RateLimiterOptions) {
  const skipInTest = opts?.skipInTest ?? true;
  return rateLimit({
    windowMs: opts?.windowMs ?? 60 * 60 * 1000,
    limit: opts?.limit ?? 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => skipInTest && env.NODE_ENV === 'test',
    handler: rateLimitHandler,
  });
}

export function createChatPostMessageLimiter(opts?: RateLimiterOptions) {
  const skipInTest = opts?.skipInTest ?? true;
  return rateLimit({
    windowMs: opts?.windowMs ?? 10 * 60 * 1000,
    limit: opts?.limit ?? 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    validate: { keyGeneratorIpFallback: false },
    keyGenerator: (req) => `chat-post:${req.params.id ?? 'unknown'}:${req.ip ?? 'unknown'}`,
    skip: () => skipInTest && env.NODE_ENV === 'test',
    handler: rateLimitHandler,
  });
}

export function createChatPollLimiter(opts?: RateLimiterOptions) {
  const skipInTest = opts?.skipInTest ?? true;
  return rateLimit({
    windowMs: opts?.windowMs ?? 60 * 1000,
    limit: opts?.limit ?? 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    validate: { keyGeneratorIpFallback: false },
    keyGenerator: (req) => `chat-poll:${req.params.id ?? 'unknown'}`,
    skip: () => skipInTest && env.NODE_ENV === 'test',
    handler: rateLimitHandler,
  });
}

export const chatThreadLimiter = createChatThreadLimiter();
export const chatPostMessageLimiter = createChatPostMessageLimiter();
export const chatPollLimiter = createChatPollLimiter();

/** Photo reading costs money per call, so it is limited per signed-in user. */
export const aiImportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `ai-import:${req.ctx?.userId ?? 'unknown'}`,
  skip: () => env.NODE_ENV === 'test',
  handler: rateLimitHandler,
});

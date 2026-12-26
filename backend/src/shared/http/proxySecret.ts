import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { AppError, ERROR_CODES } from '../errors';

export const PROXY_SECRET_HEADER = 'x-warka-proxy-secret';

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function isHealthCheckPath(pathname: string): boolean {
  return (
    pathname === '/api/v1/health' ||
    pathname === '/api/v1/health/live' ||
    pathname === '/api/v1/health/ready'
  );
}

export function createProxySecretMiddleware(rawExpectedSecret?: string) {
  const expectedSecret = rawExpectedSecret?.trim() || '';
  const expectedDigest = expectedSecret ? sha256(expectedSecret) : null;

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!expectedDigest) {
      next();
      return;
    }

    if (isHealthCheckPath(req.path)) {
      next();
      return;
    }

    const provided = req.header(PROXY_SECRET_HEADER)?.trim() || '';
    if (!provided) {
      next(new AppError(ERROR_CODES.FORBIDDEN, 403, 'Direct access is not allowed'));
      return;
    }

    const providedDigest = sha256(provided);
    if (!timingSafeEqual(providedDigest, expectedDigest)) {
      next(new AppError(ERROR_CODES.FORBIDDEN, 403, 'Invalid proxy credentials'));
      return;
    }

    next();
  };
}

import type { NextFunction, Request, Response } from 'express';
import { reportError } from './monitoring';

export const ERROR_CODES = {
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  FORBIDDEN: 'FORBIDDEN',
  PASSWORD_CHANGE_REQUIRED: 'PASSWORD_CHANGE_REQUIRED',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  NOT_FOUND: 'NOT_FOUND',
  BUSINESS_NOT_ACTIVE: 'BUSINESS_NOT_ACTIVE',
  DUPLICATE_EMAIL: 'DUPLICATE_EMAIL',
  DUPLICATE_SKU: 'DUPLICATE_SKU',
  INSUFFICIENT_STOCK: 'INSUFFICIENT_STOCK',
  SAME_LOCATION: 'SAME_LOCATION',
  ORDER_NOT_CANCELLABLE: 'ORDER_NOT_CANCELLABLE',
  PO_NOT_RECEIVABLE: 'PO_NOT_RECEIVABLE',
  RECEIVED_EXCEEDS_ORDERED: 'RECEIVED_EXCEEDS_ORDERED',
  PO_NOT_CANCELLABLE: 'PO_NOT_CANCELLABLE',
  DRAFT_PO_EXISTS: 'DRAFT_PO_EXISTS',
  INVALID_STATE_TRANSITION: 'INVALID_STATE_TRANSITION',
  IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
  REQUEST_TIMEOUT: 'REQUEST_TIMEOUT',
  RATE_LIMITED: 'RATE_LIMITED',
  AI_UNAVAILABLE: 'AI_UNAVAILABLE',
  AI_UNREADABLE: 'AI_UNREADABLE',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly status: number;
  public readonly details: unknown;

  constructor(code: ErrorCode, status: number, message: string, details: unknown = null) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(ERROR_CODES.NOT_FOUND, 404, 'Resource not found'));
}

export function createErrorHandler(isProduction = process.env.NODE_ENV === 'production') {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const requestId = req.requestId ?? null;

    if (err instanceof AppError) {
      res.status(err.status).json({
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
        ...(requestId ? { requestId } : {}),
      });
      return;
    }

    req.log?.error(
      {
        requestId,
        errName: err instanceof Error ? err.name : 'UnknownError',
        errMessage: isProduction ? 'redacted' : err instanceof Error ? err.message : String(err),
      },
      'Unhandled error'
    );
    reportError(err, requestId);

    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
        details: null,
      },
      ...(requestId ? { requestId } : {}),
    });
  };
}

export const errorHandler = createErrorHandler();

import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppError, ERROR_CODES, errorHandler, notFoundHandler } from './errors';

describe('errors', () => {
  it('formats AppError into { error: { code, message, details } } with matching status', async () => {
    const app = express();
    app.get('/fail', (_req, _res, next) => {
      next(
        new AppError(ERROR_CODES.INSUFFICIENT_STOCK, 409, 'Not enough stock', {
          available: 2,
          requested: 5,
        })
      );
    });
    app.use(notFoundHandler);
    app.use(errorHandler);

    const res = await request(app).get('/fail');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: {
        code: 'INSUFFICIENT_STOCK',
        message: 'Not enough stock',
        details: { available: 2, requested: 5 },
      },
    });
  });

  it('returns 404 NOT_FOUND from notFoundHandler', async () => {
    const app = express();
    app.use(notFoundHandler);
    app.use(errorHandler);

    const res = await request(app).get('/missing');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Resource not found',
        details: null,
      },
    });
  });

  it('returns 500 for unexpected non-AppError exceptions', async () => {
    const app = express();
    app.get('/boom', () => {
      throw new Error('Unexpected crash');
    });
    app.use(errorHandler);

    const res = await request(app).get('/boom');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
        details: null,
      },
    });
  });
});


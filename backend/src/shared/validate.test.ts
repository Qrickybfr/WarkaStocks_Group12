import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler } from './errors';
import { validate } from './validate';

describe('validate middleware', () => {
  const app = express();
  app.use(express.json());

  app.post(
    '/items/:id',
    validate({
      params: z.object({ id: z.string().min(3) }),
      query: z.object({ limit: z.coerce.number().int().positive() }),
      body: z.object({ name: z.string().min(1), price: z.number().positive() }),
    }),
    (req, res) => {
      res.json({ params: req.params, body: req.body });
    }
  );
  app.use(errorHandler);

  it('passes valid requests and parses body/params', async () => {
    const res = await request(app)
      .post('/items/abc?limit=10')
      .send({ name: 'Teff', price: 120 });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      params: { id: 'abc' },
      body: { name: 'Teff', price: 120 },
    });
  });

  it('throws VALIDATION_FAILED with field errors in details', async () => {
    const res = await request(app)
      .post('/items/a?limit=-1')
      .send({ name: '', price: -5 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(res.body.error.details).toHaveProperty('name');
    expect(res.body.error.details).toHaveProperty('price');
    expect(res.body.error.details).toHaveProperty('query.limit');
    expect(res.body.error.details).toHaveProperty('params.id');
  });
});


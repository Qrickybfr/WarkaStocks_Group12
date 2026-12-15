import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  create: vi.fn(),
}));

vi.mock('./db', () => ({
  prisma: {
    idempotencyKey: {
      findUnique: mocks.findUnique,
      create: mocks.create,
    },
  },
}));

import type { RequestContext } from './context';
import { runIdempotent, withIdempotency } from './idempotency';

const ctx: RequestContext = {
  businessId: 'biz-1',
  userId: 'user-1',
  role: 'SALES_REP',
};

describe('withIdempotency', () => {
  beforeEach(() => {
    mocks.findUnique.mockReset();
    mocks.create.mockReset();
  });

  it('returns saved response for a repeated key without re-running handler', async () => {
    mocks.findUnique.mockResolvedValueOnce({
      responseBody: { id: 'order-1', total: '250.00' },
    });
    const handler = vi.fn();

    const result = await withIdempotency(ctx, 'key-123', 'POST /api/v1/orders', handler);

    expect(result).toEqual({ id: 'order-1', total: '250.00' });
    expect(handler).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('runs handler and stores response when key is new', async () => {
    mocks.findUnique.mockResolvedValueOnce(null);
    mocks.create.mockResolvedValueOnce({});
    const handler = vi.fn().mockResolvedValue({ id: 'order-2', total: '100.00' });

    const result = await withIdempotency(ctx, 'key-456', 'POST /api/v1/orders', handler);

    expect(result).toEqual({ id: 'order-2', total: '100.00' });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(mocks.create).toHaveBeenCalledWith({
      data: {
        key: 'key-456',
        businessId: 'biz-1',
        userId: 'user-1',
        endpoint: 'POST /api/v1/orders',
        responseBody: { id: 'order-2', total: '100.00' },
      },
    });
  });

  it('runIdempotent returns saved response for a repeated key', async () => {
    mocks.findUnique.mockResolvedValueOnce({
      responseBody: { id: 'order-99', total: '500.00' },
    });
    const fn = vi.fn();

    const result = await runIdempotent(ctx, 'key-99', 'POST /api/v1/orders', fn);

    expect(result).toEqual({ id: 'order-99', total: '500.00' });
    expect(fn).not.toHaveBeenCalled();
  });
});


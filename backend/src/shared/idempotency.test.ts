import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('./db', () => ({
  prisma: {
    $transaction: mocks.transaction,
  },
}));

import type { RequestContext } from './context';
import { runIdempotent, withIdempotency } from './idempotency';

const ctx: RequestContext = {
  businessId: 'biz-1',
  userId: 'user-1',
  role: 'SALES_REP',
};

const fakeTx = {
  idempotencyKey: {
    findUnique: mocks.findUnique,
    update: mocks.update,
  },
  $queryRaw: mocks.queryRaw,
};

describe('withIdempotency', () => {
  beforeEach(() => {
    mocks.findUnique.mockReset();
    mocks.update.mockReset();
    mocks.queryRaw.mockReset();
    mocks.transaction.mockReset();
    mocks.transaction.mockImplementation(async (cb: (tx: typeof fakeTx) => unknown) => cb(fakeTx));
  });

  it('returns saved response for a repeated key without re-running handler', async () => {
    mocks.findUnique.mockResolvedValueOnce({
      responseBody: { id: 'order-1', total: '250.00' },
    });
    const handler = vi.fn();

    const result = await withIdempotency(ctx, 'key-123', 'POST /api/v1/orders', handler);

    expect(result).toEqual({ id: 'order-1', total: '250.00' });
    expect(handler).not.toHaveBeenCalled();
    expect(mocks.queryRaw).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('reserves key atomically, passes tx to handler, and stores response', async () => {
    mocks.findUnique.mockResolvedValueOnce(null);
    mocks.queryRaw.mockResolvedValueOnce([{ id: 'idem-1' }]);
    mocks.update.mockResolvedValueOnce({});
    const handler = vi.fn().mockResolvedValue({ id: 'order-2', total: '100.00' });

    const result = await withIdempotency(ctx, 'key-456', 'POST /api/v1/orders', handler);

    expect(result).toEqual({ id: 'order-2', total: '100.00' });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(fakeTx);
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 'idem-1' },
      data: { responseBody: { id: 'order-2', total: '100.00' } },
    });
  });

  it('returns winner response when concurrent insert conflicts', async () => {
    mocks.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ responseBody: { id: 'order-winner', total: '300.00' } });
    mocks.queryRaw.mockResolvedValueOnce([]);
    const handler = vi.fn();

    const result = await runIdempotent(ctx, 'key-race', 'POST /api/v1/orders', handler);

    expect(result).toEqual({ id: 'order-winner', total: '300.00' });
    expect(handler).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('propagates handler failure without updating key so transaction rolls back for retry', async () => {
    mocks.findUnique.mockResolvedValueOnce(null);
    mocks.queryRaw.mockResolvedValueOnce([{ id: 'idem-fail' }]);
    const handler = vi.fn().mockRejectedValue(new Error('insufficient stock'));

    await expect(runIdempotent(ctx, 'key-fail', 'POST /api/v1/orders', handler)).rejects.toThrow(
      'insufficient stock'
    );
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

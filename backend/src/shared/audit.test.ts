import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
}));

vi.mock('./db', () => ({
  prisma: {
    auditLog: {
      create: mocks.create,
    },
  },
}));

import { writeAudit } from './audit';
import type { Ctx } from './context';

describe('writeAudit', () => {
  beforeEach(() => {
    mocks.create.mockReset();
  });

  it('writes an audit log row using prisma', async () => {
    mocks.create.mockResolvedValueOnce({});
    const ctx: Ctx = { userId: 'user-1', businessId: 'biz-1', role: 'BUSINESS_ADMIN' };

    await writeAudit(ctx, 'CREATE', 'Product', 'prod-1');

    expect(mocks.create).toHaveBeenCalledWith({
      data: {
        businessId: 'biz-1',
        userId: 'user-1',
        action: 'CREATE',
        entity: 'Product',
        entityId: 'prod-1',
      },
    });
  });

  it('uses provided transaction client when passed', async () => {
    const txCreate = vi.fn().mockResolvedValueOnce({});
    const tx = { auditLog: { create: txCreate } } as unknown as Parameters<typeof writeAudit>[4];
    const ctx: Ctx = { userId: 'super-1', businessId: null, role: 'SUPER_ADMIN' };

    await writeAudit(ctx, 'APPROVE', 'Business', 'biz-2', tx);

    expect(txCreate).toHaveBeenCalledWith({
      data: {
        businessId: null,
        userId: 'super-1',
        action: 'APPROVE',
        entity: 'Business',
        entityId: 'biz-2',
      },
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });
});


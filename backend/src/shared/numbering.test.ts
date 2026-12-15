import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    'postgresql://warka:warka_dev_password@localhost:5433/warka_test?schema=public';
  process.env.JWT_SECRET = 'test-jwt-secret-value-at-least-32-chars';
  process.env.COOKIE_SECRET = 'test-cookie-secret-value';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  process.env.PORT = '4000';
});

import { createTestBusiness, truncateAllTables } from '../../tests/helpers';
import { pool, prisma } from './db';
import { nextNumber } from './numbering';

describe('nextNumber (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('produces 20 unique and gap-free numbers under 20 parallel calls', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });

    const numbers = await Promise.all(
      Array.from({ length: 20 }, () =>
        prisma.$transaction((tx) => nextNumber(tx, biz.id, 'sales_order', 'SO', 6))
      )
    );

    const unique = new Set(numbers);
    expect(unique.size).toBe(20);

    const expected = Array.from({ length: 20 }, (_, i) => `SO-${String(i + 1).padStart(6, '0')}`);
    expect([...numbers].sort()).toEqual(expected);
  });

  it('does not consume a number when the transaction rolls back', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });

    let rolledBackNumber = '';
    await expect(
      prisma.$transaction(async (tx) => {
        rolledBackNumber = await nextNumber(tx, biz.id, 'sales_order', 'SO', 6);
        throw new Error('Force rollback');
      })
    ).rejects.toThrow('Force rollback');

    expect(rolledBackNumber).toBe('SO-000001');

    const committedNumber = await prisma.$transaction((tx) =>
      nextNumber(tx, biz.id, 'sales_order', 'SO', 6)
    );
    expect(committedNumber).toBe('SO-000001');
  });
});


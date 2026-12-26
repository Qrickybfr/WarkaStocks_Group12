import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    'postgresql://warka:warka_dev_password@localhost:5433/warka_stocks_test?schema=public';
  process.env.JWT_SECRET = 'test-jwt-secret-value-at-least-32-chars';
  process.env.COOKIE_SECRET = 'test-cookie-secret-value';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  process.env.PORT = '4000';
});

import { createSuperAdmin } from '../src/scripts/create-super-admin';
import { assertCanRunDemoSeed } from '../src/scripts/seed-demo';
import { isTransientDbConnectionError, withDbReadRetry } from '../src/shared/db';
import { assertSafeTestDatabaseUrl } from '../src/shared/dbGuard';
import { truncateAllTables } from './helpers/factories';

describe('Phase 4 hardening utilities', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  describe('assertSafeTestDatabaseUrl', () => {
    it('accepts localhost/127.0.0.1/::1 URLs ending in _test', () => {
      expect(() =>
        assertSafeTestDatabaseUrl('postgresql://warka:pw@localhost:5433/warka_stocks_test?schema=public')
      ).not.toThrow();
      expect(() =>
        assertSafeTestDatabaseUrl('postgres://warka:pw@127.0.0.1:5432/app_test')
      ).not.toThrow();
      expect(() =>
        assertSafeTestDatabaseUrl('postgresql://warka:pw@[::1]:5432/app_test')
      ).not.toThrow();
    });

    it('rejects missing, invalid, non-local, and non-_test URLs', () => {
      expect(() => assertSafeTestDatabaseUrl(undefined)).toThrow();
      expect(() => assertSafeTestDatabaseUrl('not-a-url')).toThrow();
      expect(() =>
        assertSafeTestDatabaseUrl('postgresql://u:p@ep-cool-pooler.neon.tech/warka_stocks_test')
      ).toThrow(/non-local/i);
      expect(() =>
        assertSafeTestDatabaseUrl('postgresql://u:p@localhost:5433/warka_stocks')
      ).toThrow(/_test/i);
    });
  });

  describe('withDbReadRetry', () => {
    it('detects transient Neon/Postgres connection drops and retries once', async () => {
      const dropErr = Object.assign(new Error('Connection terminated unexpectedly'), {
        code: '57P01',
      });
      expect(isTransientDbConnectionError(dropErr)).toBe(true);

      const op = vi
        .fn<() => Promise<string>>()
        .mockRejectedValueOnce(dropErr)
        .mockResolvedValueOnce('ok');

      await expect(withDbReadRetry(op, 0)).resolves.toBe('ok');
      expect(op).toHaveBeenCalledTimes(2);
    });

    it('does not retry non-transient application or SQL errors', async () => {
      const sqlErr = Object.assign(new Error('duplicate key value violates unique constraint'), {
        code: '23505',
      });
      expect(isTransientDbConnectionError(sqlErr)).toBe(false);

      const op = vi.fn<() => Promise<string>>().mockRejectedValue(sqlErr);
      await expect(withDbReadRetry(op, 0)).rejects.toThrow(/duplicate key/i);
      expect(op).toHaveBeenCalledTimes(1);
    });

    it('stops after a single retry when connection keeps failing', async () => {
      const dropErr = new Error('Connection terminated unexpectedly');
      const op = vi.fn<() => Promise<string>>().mockRejectedValue(dropErr);
      await expect(withDbReadRetry(op, 0)).rejects.toThrow(/terminated/i);
      expect(op).toHaveBeenCalledTimes(2);
    });
  });

  describe('assertCanRunDemoSeed', () => {
    it('refuses production unless CONFIRM_DEMO_SEED=YES', () => {
      expect(() => assertCanRunDemoSeed({ NODE_ENV: 'production' })).toThrow(/production/i);
      expect(() =>
        assertCanRunDemoSeed({ NODE_ENV: 'production', CONFIRM_DEMO_SEED: 'no' })
      ).toThrow(/production/i);
      expect(() =>
        assertCanRunDemoSeed({ NODE_ENV: 'production', CONFIRM_DEMO_SEED: 'YES' })
      ).not.toThrow();
      expect(() => assertCanRunDemoSeed({ NODE_ENV: 'development' })).not.toThrow();
    });
  });

  describe('createSuperAdmin', () => {
    it('creates a SUPER_ADMIN user, validates password policy, and rejects duplicates', async () => {
      await expect(
        createSuperAdmin({
          email: 'weak@warka.et',
          name: 'Weak Admin',
          password: 'short',
        })
      ).rejects.toThrow();

      const admin = await createSuperAdmin({
        email: 'Root@Warka.et',
        name: 'Root Admin',
        password: 'StrongPassword123',
      });
      expect(admin.role).toBe('SUPER_ADMIN');
      expect(admin.email).toBe('root@warka.et');

      await expect(
        createSuperAdmin({
          email: 'root@warka.et',
          name: 'Duplicate Admin',
          password: 'StrongPassword123',
        })
      ).rejects.toThrow(/already exists/i);
    });
  });
});

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

import { app } from '../src/app';
import { createSuperAdmin } from '../src/scripts/create-super-admin';
import { assertCanRunDemoSeed } from '../src/scripts/seed-demo';
import { isTransientDbConnectionError, prisma, withDbReadRetry } from '../src/shared/db';
import {
  assertSafeDevSeedDatabaseUrl,
  assertSafeTestDatabaseUrl,
} from '../src/shared/dbGuard';
import { loginAs } from './helpers/auth';
import {
  createTestBusiness,
  createTestUser,
  truncateAllTables,
} from './helpers/factories';

describe('Phase 4 hardening utilities', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

    it('retries safe real-request reads once on transient Neon connection drop', async () => {
      const biz = await createTestBusiness();
      const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
      const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
        businessId: biz.id,
        userId: owner.id,
      });

      const dropErr = Object.assign(new Error('Connection terminated unexpectedly'), {
        code: '57P01',
      });

      // Retry on auth middleware read
      const originalUserFindUnique = prisma.user.findUnique.bind(prisma.user);
      const userSpy = vi
        .spyOn(prisma.user, 'findUnique')
        .mockRejectedValueOnce(dropErr)
        .mockImplementation((args) => originalUserFindUnique(args));

      // Retry on module list read (customers)
      const originalCustomerFindMany = prisma.customer.findMany.bind(prisma.customer);
      const customerSpy = vi
        .spyOn(prisma.customer, 'findMany')
        .mockRejectedValueOnce(dropErr)
        .mockImplementation((args) => originalCustomerFindMany(args));

      const res = await request(app)
        .get('/api/v1/customers')
        .set('Cookie', cookieHeader)
        .expect(200);

      expect(res.body.items).toEqual([]);
      expect(userSpy).toHaveBeenCalledTimes(2);
      expect(customerSpy).toHaveBeenCalledTimes(2);
    });

    it('never retries writes or transactions on transient errors', async () => {
      const biz = await createTestBusiness();
      const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
      const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
        businessId: biz.id,
        userId: owner.id,
      });

      const dropErr = Object.assign(new Error('Connection terminated unexpectedly'), {
        code: '57P01',
      });

      const txSpy = vi
        .spyOn(prisma, '$transaction')
        .mockRejectedValueOnce(dropErr);

      await request(app)
        .post('/api/v1/customers')
        .set('Cookie', cookieHeader)
        .send({ name: 'No Retry Co', phone: '+251911223344' })
        .expect(500);

      expect(txSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('seed database guards', () => {
    it('assertSafeDevSeedDatabaseUrl allows only local hosts and never allows remote hosts regardless of NODE_ENV', () => {
      expect(() =>
        assertSafeDevSeedDatabaseUrl('postgresql://u:p@localhost:5433/warka_stocks', {
          NODE_ENV: 'development',
        })
      ).not.toThrow();
      expect(() =>
        assertSafeDevSeedDatabaseUrl('postgresql://u:p@127.0.0.1:5433/warka_stocks', {
          NODE_ENV: 'test',
        })
      ).not.toThrow();
      expect(() =>
        assertSafeDevSeedDatabaseUrl('postgresql://u:p@[::1]:5433/warka_stocks', {})
      ).not.toThrow();

      // Always refuse production even on localhost
      expect(() =>
        assertSafeDevSeedDatabaseUrl('postgresql://u:p@localhost:5433/warka_stocks', {
          NODE_ENV: 'production',
        })
      ).toThrow(/production/i);

      // Always refuse non-local hosts regardless of NODE_ENV or confirmation flags
      for (const nodeEnv of ['development', 'test', 'production', undefined]) {
        expect(() =>
          assertSafeDevSeedDatabaseUrl(
            'postgresql://u:p@ep-cool-pooler.neon.tech/warka_stocks',
            {
              NODE_ENV: nodeEnv,
              CONFIRM_DEMO_SEED: 'YES',
              FORCE: 'YES',
            }
          )
        ).toThrow(/non-local|production/i);
      }

      // Refuse remote host passed via libpq query parameter
      expect(() =>
        assertSafeDevSeedDatabaseUrl(
          'postgresql://u:p@localhost:5433/warka_stocks?host=ep-remote.neon.tech',
          { NODE_ENV: 'development' }
        )
      ).toThrow(/non-local/i);

      expect(() => assertSafeDevSeedDatabaseUrl(undefined, { NODE_ENV: 'development' })).toThrow();
      expect(() => assertSafeDevSeedDatabaseUrl('not-a-url', { NODE_ENV: 'development' })).toThrow();
    });

    it('assertCanRunDemoSeed refuses non-local hosts by default regardless of NODE_ENV and requires CONFIRM_DEMO_SEED=YES', () => {
      const localUrl = 'postgresql://u:p@localhost:5433/warka_stocks';
      const remoteUrl = 'postgresql://u:p@ep-cool-pooler.neon.tech/warka_stocks';

      // Local dev/test allowed
      expect(() =>
        assertCanRunDemoSeed({ NODE_ENV: 'development', DATABASE_URL: localUrl })
      ).not.toThrow();
      expect(() =>
        assertCanRunDemoSeed({ NODE_ENV: 'test', DATABASE_URL: localUrl })
      ).not.toThrow();

      // Local production still requires confirmation
      expect(() =>
        assertCanRunDemoSeed({ NODE_ENV: 'production', DATABASE_URL: localUrl })
      ).toThrow(/production/i);
      expect(() =>
        assertCanRunDemoSeed({
          NODE_ENV: 'production',
          DATABASE_URL: localUrl,
          CONFIRM_DEMO_SEED: 'YES',
        })
      ).not.toThrow();

      // Non-local host refused by default whatever NODE_ENV says
      for (const nodeEnv of ['development', 'test', 'production', undefined]) {
        expect(() =>
          assertCanRunDemoSeed({ NODE_ENV: nodeEnv, DATABASE_URL: remoteUrl })
        ).toThrow(/non-local/i);
        expect(() =>
          assertCanRunDemoSeed({
            NODE_ENV: nodeEnv,
            DATABASE_URL: remoteUrl,
            CONFIRM_DEMO_SEED: 'yes',
          })
        ).toThrow(/non-local/i);
      }

      // Non-local host allowed ONLY with explicit CONFIRM_DEMO_SEED=YES
      expect(() =>
        assertCanRunDemoSeed({
          NODE_ENV: 'development',
          DATABASE_URL: remoteUrl,
          CONFIRM_DEMO_SEED: 'YES',
        })
      ).not.toThrow();
      expect(() =>
        assertCanRunDemoSeed({
          NODE_ENV: 'production',
          DATABASE_URL: remoteUrl,
          CONFIRM_DEMO_SEED: 'YES',
        })
      ).not.toThrow();
    });

    it('CLI seed scripts refuse a non-local DATABASE_URL even when NODE_ENV=development', () => {
      const backendRoot = path.resolve(__dirname, '..');
      // Run tsx through node: the node_modules/.bin launcher cannot be spawned on Windows.
      const tsxCli = path.resolve(backendRoot, 'node_modules/tsx/dist/cli.mjs');
      const fakeRemoteUrl = 'postgresql://user:pass@remote-db.invalid:5432/warka_stocks';

      const devSeed = spawnSync(process.execPath, [tsxCli, 'prisma/seed.ts'], {
        cwd: backendRoot,
        env: {
          ...process.env,
          NODE_ENV: 'development',
          DATABASE_URL: fakeRemoteUrl,
          CONFIRM_DEMO_SEED: 'YES',
        },
        encoding: 'utf8',
        timeout: 15_000,
      });
      expect(devSeed.status).not.toBe(0);
      expect(`${devSeed.stdout}\n${devSeed.stderr}`).toMatch(/non-local/i);

      const demoSeed = spawnSync(process.execPath, [tsxCli, 'src/scripts/seed-demo.ts'], {
        cwd: backendRoot,
        env: {
          ...process.env,
          NODE_ENV: 'development',
          DATABASE_URL: fakeRemoteUrl,
          CONFIRM_DEMO_SEED: '',
        },
        encoding: 'utf8',
        timeout: 15_000,
      });
      expect(demoSeed.status).not.toBe(0);
      expect(`${demoSeed.stdout}\n${demoSeed.stderr}`).toMatch(/non-local/i);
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

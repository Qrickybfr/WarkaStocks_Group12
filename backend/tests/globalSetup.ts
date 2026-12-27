import 'dotenv/config';
import { execSync } from 'node:child_process';
import { Pool } from 'pg';
import { assertSafeTestDatabaseUrl } from '../src/shared/dbGuard';

export async function setup(): Promise<void> {
  const testDbUrl = assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);

  // Ensure all Vitest workers and Prisma CLI target warka_test instead of dev DB
  process.env.DATABASE_URL = testDbUrl;

  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: testDbUrl,
    },
  });

  const pool = new Pool({ connectionString: testDbUrl });
  try {
    await pool.query(`
      TRUNCATE TABLE
        "RestockRun",
        "RestockDismissal",
        "BusinessSetting",
        "ChatMessage",
        "ChatThread",
        "PasswordResetRequest",
        "BusinessApplication",
        "Counter",
        "IdempotencyKey",
        "AuditLog",
        "PurchaseOrderItem",
        "PurchaseOrder",
        "Supplier",
        "SalesOrderItem",
        "SalesOrder",
        "Customer",
        "StockMovement",
        "StockLevel",
        "Product",
        "Category",
        "Location",
        "User",
        "Business"
      RESTART IDENTITY CASCADE;
    `);
  } finally {
    await pool.end();
  }
}


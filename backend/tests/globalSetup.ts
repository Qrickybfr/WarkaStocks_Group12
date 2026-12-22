import 'dotenv/config';
import { execSync } from 'node:child_process';
import { Pool } from 'pg';

export async function setup(): Promise<void> {
  const testDbUrl = process.env.TEST_DATABASE_URL;
  if (!testDbUrl) {
    throw new Error('TEST_DATABASE_URL is required in .env to run tests against warka_test');
  }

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


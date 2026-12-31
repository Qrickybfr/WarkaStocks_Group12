-- CreateEnum
CREATE TYPE "StockImportStatus" AS ENUM ('DRAFT', 'CONFIRMED');

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "createdBy" TEXT,
ADD COLUMN     "notes" TEXT;

-- AlterTable
ALTER TABLE "SalesOrder" ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "confirmedAt" TIMESTAMP(3),
ADD COLUMN     "locationId" TEXT;

-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "createdBy" TEXT,
ADD COLUMN     "receivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "metadata" JSONB;

-- AlterTable
ALTER TABLE "IdempotencyKey" ADD COLUMN     "requestHash" TEXT;

-- CreateTable
CREATE TABLE "StockImport" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "status" "StockImportStatus" NOT NULL DEFAULT 'DRAFT',
    "extractedRows" JSONB NOT NULL,
    "confirmedRows" JSONB,
    "locationId" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),

    CONSTRAINT "StockImport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockImport_businessId_createdAt_idx" ON "StockImport"("businessId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "SalesOrder_businessId_locationId_createdAt_idx" ON "SalesOrder"("businessId", "locationId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesOrder" ADD CONSTRAINT "SalesOrder_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockImport" ADD CONSTRAINT "StockImport_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockImport" ADD CONSTRAINT "StockImport_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockImport" ADD CONSTRAINT "StockImport_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: the branch of an existing order was only recorded on its SALE movements.
UPDATE "SalesOrder" so
SET "locationId" = m."locationId"
FROM (
  SELECT DISTINCT ON ("businessId", "reason") "businessId", "reason", "locationId"
  FROM "StockMovement"
  WHERE "type" = 'SALE' AND "reason" IS NOT NULL
  ORDER BY "businessId", "reason", "createdAt" ASC
) m
WHERE m."businessId" = so."businessId"
  AND m."reason" IN ('Order ' || so."orderNumber", so."orderNumber");

-- Backfill: best available times for steps that were not recorded before.
UPDATE "SalesOrder" SET "confirmedAt" = "createdAt" WHERE "status" IN ('CONFIRMED', 'COMPLETED');
UPDATE "SalesOrder" SET "completedAt" = "updatedAt" WHERE "status" = 'COMPLETED';
UPDATE "SalesOrder" SET "cancelledAt" = "updatedAt" WHERE "status" = 'CANCELLED';
UPDATE "PurchaseOrder" SET "receivedAt" = "updatedAt" WHERE "status" = 'RECEIVED';

-- Restock approvals used a second counter ('PO') that handed out numbers already
-- taken by the 'purchase_order' counter. Continue from the highest number in use.
INSERT INTO "Counter" ("id", "businessId", "name", "value")
SELECT gen_random_uuid()::text, used."businessId", 'purchase_order', MAX(used."value")
FROM (
  SELECT "businessId", SUBSTRING("poNumber" FROM 4)::int AS "value"
  FROM "PurchaseOrder" WHERE "poNumber" ~ '^PO-[0-9]{1,9}$'
  UNION ALL
  SELECT "businessId", "value" FROM "Counter" WHERE "name" IN ('PO', 'purchase_order')
) used
GROUP BY used."businessId"
ON CONFLICT ("businessId", "name")
DO UPDATE SET "value" = GREATEST("Counter"."value", EXCLUDED."value");
DELETE FROM "Counter" WHERE "name" = 'PO';

-- Audit log and stock movements are append-only. A maintenance transaction may
-- opt out with: SELECT set_config('warka.allow_history_change', 'on', true);
CREATE FUNCTION "forbid_history_change"() RETURNS trigger AS $$
BEGIN
  IF current_setting('warka.allow_history_change', true) = 'on' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  RAISE EXCEPTION '% rows are append-only and cannot be changed or deleted', TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "AuditLog_append_only" BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION "forbid_history_change"();
CREATE TRIGGER "StockMovement_append_only" BEFORE UPDATE OR DELETE ON "StockMovement"
  FOR EACH ROW EXECUTE FUNCTION "forbid_history_change"();

-- A row may only point at records of its own business. Trigger arguments are
-- pairs of (column, referenced table).
CREATE FUNCTION "assert_same_business"() RETURNS trigger AS $$
DECLARE
  i int := 0;
  ref_id text;
  ref_business text;
BEGIN
  WHILE i < TG_NARGS LOOP
    ref_id := to_jsonb(NEW) ->> TG_ARGV[i];
    IF ref_id IS NOT NULL THEN
      EXECUTE format('SELECT "businessId" FROM %I WHERE "id" = $1', TG_ARGV[i + 1])
        INTO ref_business USING ref_id;
      IF ref_business IS NOT NULL AND ref_business <> NEW."businessId" THEN
        RAISE EXCEPTION '%.% refers to a record of another business', TG_TABLE_NAME, TG_ARGV[i]
          USING ERRCODE = 'foreign_key_violation';
      END IF;
    END IF;
    i := i + 2;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Product_same_business" BEFORE INSERT OR UPDATE OF "businessId", "categoryId" ON "Product"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_business"('categoryId', 'Category');
CREATE TRIGGER "StockLevel_same_business" BEFORE INSERT OR UPDATE OF "businessId", "productId", "locationId" ON "StockLevel"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_business"('productId', 'Product', 'locationId', 'Location');
CREATE TRIGGER "StockMovement_same_business" BEFORE INSERT ON "StockMovement"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_business"('productId', 'Product', 'locationId', 'Location');
CREATE TRIGGER "SalesOrder_same_business" BEFORE INSERT OR UPDATE OF "businessId", "customerId", "locationId" ON "SalesOrder"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_business"('customerId', 'Customer', 'locationId', 'Location');
CREATE TRIGGER "SalesOrderItem_same_business" BEFORE INSERT OR UPDATE OF "businessId", "salesOrderId", "productId" ON "SalesOrderItem"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_business"('salesOrderId', 'SalesOrder', 'productId', 'Product');
CREATE TRIGGER "PurchaseOrder_same_business" BEFORE INSERT OR UPDATE OF "businessId", "supplierId", "locationId" ON "PurchaseOrder"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_business"('supplierId', 'Supplier', 'locationId', 'Location');
CREATE TRIGGER "PurchaseOrderItem_same_business" BEFORE INSERT OR UPDATE OF "businessId", "purchaseOrderId", "productId" ON "PurchaseOrderItem"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_business"('purchaseOrderId', 'PurchaseOrder', 'productId', 'Product');

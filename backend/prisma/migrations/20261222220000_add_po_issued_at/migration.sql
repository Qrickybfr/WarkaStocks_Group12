-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN "issuedAt" TIMESTAMP(3);

-- Backfill already-issued/received POs
UPDATE "PurchaseOrder"
SET "issuedAt" = "updatedAt"
WHERE "status" IN ('ISSUED', 'PARTIALLY_RECEIVED', 'RECEIVED')
  AND "issuedAt" IS NULL;

-- CreateIndex
CREATE INDEX "PurchaseOrder_businessId_issuedAt_idx" ON "PurchaseOrder"("businessId", "issuedAt" DESC);


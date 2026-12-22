-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN "locationId" TEXT;

-- CreateIndex
CREATE INDEX "PurchaseOrder_businessId_locationId_createdAt_idx" ON "PurchaseOrder"("businessId", "locationId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;


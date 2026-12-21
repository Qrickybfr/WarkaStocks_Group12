-- CreateTable
CREATE TABLE "Counter" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Counter_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Counter_businessId_idx" ON "Counter"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "Counter_businessId_name_key" ON "Counter"("businessId", "name");

-- CreateIndex
CREATE INDEX "AuditLog_businessId_createdAt_idx" ON "AuditLog"("businessId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Customer_businessId_name_idx" ON "Customer"("businessId", "name");

-- CreateIndex
CREATE INDEX "Customer_businessId_phone_idx" ON "Customer"("businessId", "phone");

-- CreateIndex
CREATE INDEX "Product_businessId_active_idx" ON "Product"("businessId", "active");

-- CreateIndex
CREATE INDEX "PurchaseOrder_businessId_status_createdAt_idx" ON "PurchaseOrder"("businessId", "status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "SalesOrder_businessId_status_createdAt_idx" ON "SalesOrder"("businessId", "status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "SalesOrder_businessId_createdAt_idx" ON "SalesOrder"("businessId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "SalesOrder_businessId_customerId_createdAt_idx" ON "SalesOrder"("businessId", "customerId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "StockMovement_businessId_productId_createdAt_idx" ON "StockMovement"("businessId", "productId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "StockMovement_businessId_createdAt_idx" ON "StockMovement"("businessId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "Counter" ADD CONSTRAINT "Counter_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "RestockDismissal" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "dismissedBy" TEXT NOT NULL,
    "dismissedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RestockDismissal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RestockDismissal_businessId_idx" ON "RestockDismissal"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "RestockDismissal_businessId_productId_key" ON "RestockDismissal"("businessId", "productId");

-- AddForeignKey
ALTER TABLE "RestockDismissal" ADD CONSTRAINT "RestockDismissal_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestockDismissal" ADD CONSTRAINT "RestockDismissal_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestockDismissal" ADD CONSTRAINT "RestockDismissal_dismissedBy_fkey" FOREIGN KEY ("dismissedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

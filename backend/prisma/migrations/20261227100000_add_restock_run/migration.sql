-- CreateEnum
CREATE TYPE "RestockRunTrigger" AS ENUM ('NIGHTLY', 'ON_DEMAND');

-- CreateTable
CREATE TABLE "RestockRun" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "trigger" "RestockRunTrigger" NOT NULL,
    "nightlyDate" TEXT,
    "productsEvaluated" INTEGER NOT NULL,
    "recommendedCount" INTEGER NOT NULL,
    "insufficientHistoryCount" INTEGER NOT NULL,
    "items" JSONB NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RestockRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RestockRun_businessId_createdAt_idx" ON "RestockRun"("businessId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "RestockRun_businessId_nightlyDate_key" ON "RestockRun"("businessId", "nightlyDate");

-- AddForeignKey
ALTER TABLE "RestockRun" ADD CONSTRAINT "RestockRun_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestockRun" ADD CONSTRAINT "RestockRun_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

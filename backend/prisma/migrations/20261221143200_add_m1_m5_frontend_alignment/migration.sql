-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('AWAITING_REVIEW', 'PENDING_MOTI', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED');

-- AlterEnum
ALTER TYPE "MovementType" ADD VALUE 'OPENING_IMPORT';

-- CreateSequence
CREATE SEQUENCE IF NOT EXISTS "application_code_seq" START 1;

-- DropForeignKey
ALTER TABLE "Product" DROP CONSTRAINT "Product_categoryId_fkey";

-- DropIndex
DROP INDEX IF EXISTS "Product_businessId_sku_key";

-- AlterTable
ALTER TABLE "Business" ADD COLUMN "address" TEXT,
ADD COLUMN "phone" TEXT;

-- AlterTable
ALTER TABLE "Location" ADD COLUMN "phone" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "imageUrl" TEXT,
ALTER COLUMN "categoryId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "locationId" TEXT,
ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "BusinessApplication" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "applicationCode" TEXT NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'AWAITING_REVIEW',
    "flagged" BOOLEAN NOT NULL DEFAULT false,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "workEmail" TEXT NOT NULL,
    "countryCode" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "corporateRole" TEXT NOT NULL,
    "nationalId" TEXT NOT NULL,
    "legalCompanyName" TEXT NOT NULL,
    "companyWebsite" TEXT,
    "registeredAddress" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "tradeLicenseNumber" TEXT,
    "tradeLicenseExpiry" TEXT,
    "tradeLicenseFile" JSONB,
    "digitalSignature" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BusinessApplication_businessId_key" ON "BusinessApplication"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessApplication_applicationCode_key" ON "BusinessApplication"("applicationCode");

-- CreateIndex
CREATE INDEX "BusinessApplication_status_submittedAt_idx" ON "BusinessApplication"("status", "submittedAt" DESC);

-- CreateIndex
CREATE INDEX "User_locationId_idx" ON "User"("locationId");

-- Partial unique indexes for active products (case-insensitive trimmed SKU & normalized name)
CREATE UNIQUE INDEX "Product_businessId_sku_active_key"
  ON "Product"("businessId", LOWER(TRIM("sku")))
  WHERE "active" = true;

CREATE UNIQUE INDEX "Product_businessId_name_active_key"
  ON "Product"("businessId", regexp_replace(LOWER(TRIM("name")), '\s+', ' ', 'g'))
  WHERE "active" = true;

-- AddForeignKey
ALTER TABLE "BusinessApplication" ADD CONSTRAINT "BusinessApplication_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill existing staff users' locationId with their business's first active location
UPDATE "User" u
SET "locationId" = (
  SELECT l."id"
  FROM "Location" l
  WHERE l."businessId" = u."businessId" AND l."active" = true
  ORDER BY l."name" ASC, l."createdAt" ASC
  LIMIT 1
)
WHERE u."role" IN ('STOREKEEPER', 'SALES_REP')
  AND u."locationId" IS NULL
  AND u."businessId" IS NOT NULL;


-- AlterTable: when the Super Admin closed the account. Its data is deleted
-- CLOSED_BUSINESS_RETENTION_DAYS later; reactivating before then clears both.
ALTER TABLE "Business" ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "closedBy" TEXT;

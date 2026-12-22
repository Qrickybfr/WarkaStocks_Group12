-- AlterTable
ALTER TABLE "User" ADD COLUMN "roles" "Role"[] NOT NULL DEFAULT ARRAY[]::"Role"[];

-- Backfill existing users' roles array from their primary role
UPDATE "User" SET "roles" = ARRAY["role"]::"Role"[] WHERE cardinality("roles") = 0;


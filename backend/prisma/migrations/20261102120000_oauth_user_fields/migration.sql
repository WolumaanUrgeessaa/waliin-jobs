-- OAuth social login for candidates: allow password-less accounts and store
-- the linked provider identity + avatar URL. Existing password-based users
-- keep their hash; the column simply becomes nullable for OAuth-only users.

-- AlterTable: allow OAuth-only accounts (no password)
ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;

-- AddColumns for OAuth linkage + avatar
ALTER TABLE "User" ADD COLUMN "oauthProvider" TEXT;
ALTER TABLE "User" ADD COLUMN "externalId" TEXT;
ALTER TABLE "User" ADD COLUMN "photoUrl" TEXT;

-- CreateIndex: one account per provider identity (NULLs are distinct in PG)
CREATE UNIQUE INDEX "User_oauthProvider_externalId_key" ON "User"("oauthProvider", "externalId");

ALTER TABLE "User" ADD COLUMN "plumes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "equipped" JSONB;

CREATE TABLE "ChallengeClaim" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "reward" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChallengeClaim_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ChallengeClaim_userId_challengeId_periodKey_key" ON "ChallengeClaim"("userId", "challengeId", "periodKey");
CREATE INDEX "ChallengeClaim_userId_createdAt_idx" ON "ChallengeClaim"("userId", "createdAt");
ALTER TABLE "ChallengeClaim" ADD CONSTRAINT "ChallengeClaim_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "UserItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserItem_userId_itemId_key" ON "UserItem"("userId", "itemId");
ALTER TABLE "UserItem" ADD CONSTRAINT "UserItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Moderation : journal, sanctions, signalements, contestations, notes, annonces, reglages.
ALTER TABLE "Story" ADD COLUMN "removedAt" TIMESTAMP(3), ADD COLUMN "removedReason" TEXT;
ALTER TABLE "Comment" ADD COLUMN "removedAt" TIMESTAMP(3);

CREATE TABLE "AdminAuditLog" ("id" TEXT NOT NULL, "adminId" TEXT NOT NULL, "action" TEXT NOT NULL, "targetType" TEXT NOT NULL, "targetId" TEXT NOT NULL, "reason" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id"));
CREATE INDEX "AdminAuditLog_createdAt_idx" ON "AdminAuditLog"("createdAt");
CREATE INDEX "AdminAuditLog_targetType_targetId_idx" ON "AdminAuditLog"("targetType", "targetId");

CREATE TABLE "Sanction" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "type" TEXT NOT NULL, "reason" TEXT NOT NULL, "expiresAt" TIMESTAMP(3), "liftedAt" TIMESTAMP(3), "acknowledgedAt" TIMESTAMP(3), "createdBy" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "Sanction_pkey" PRIMARY KEY ("id"));
CREATE INDEX "Sanction_userId_idx" ON "Sanction"("userId");
ALTER TABLE "Sanction" ADD CONSTRAINT "Sanction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ContentReport" ("id" TEXT NOT NULL, "reporterId" TEXT NOT NULL, "targetType" TEXT NOT NULL, "targetId" TEXT NOT NULL, "targetUserId" TEXT, "reason" TEXT NOT NULL, "snapshot" TEXT, "status" TEXT NOT NULL DEFAULT 'OPEN', "resolution" TEXT, "resolvedBy" TEXT, "resolvedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "ContentReport_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "ContentReport_reporterId_targetType_targetId_key" ON "ContentReport"("reporterId", "targetType", "targetId");
CREATE INDEX "ContentReport_status_createdAt_idx" ON "ContentReport"("status", "createdAt");
CREATE INDEX "ContentReport_targetUserId_idx" ON "ContentReport"("targetUserId");

CREATE TABLE "Appeal" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "sanctionId" TEXT NOT NULL, "text" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'OPEN', "decisionNote" TEXT, "reviewerId" TEXT, "decidedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "Appeal_pkey" PRIMARY KEY ("id"));
CREATE INDEX "Appeal_status_idx" ON "Appeal"("status");
ALTER TABLE "Appeal" ADD CONSTRAINT "Appeal_sanctionId_fkey" FOREIGN KEY ("sanctionId") REFERENCES "Sanction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ModerationNote" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "adminId" TEXT NOT NULL, "text" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "ModerationNote_pkey" PRIMARY KEY ("id"));
CREATE INDEX "ModerationNote_userId_idx" ON "ModerationNote"("userId");
ALTER TABLE "ModerationNote" ADD CONSTRAINT "ModerationNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Announcement" ("id" TEXT NOT NULL, "title" TEXT NOT NULL, "body" TEXT NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true, "createdBy" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id"));

CREATE TABLE "AppSetting" ("key" TEXT NOT NULL, "value" JSONB NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key"));

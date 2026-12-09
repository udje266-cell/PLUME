ALTER TABLE "Chapter" ADD COLUMN "scheduledAt" TIMESTAMP(3);
CREATE INDEX "Chapter_scheduledAt_idx" ON "Chapter"("scheduledAt");

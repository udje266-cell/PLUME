-- Journal d'activite d'ecriture (succes d'auteur). Additive et idempotente.
CREATE TABLE IF NOT EXISTS "WritingActivity" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "storyId" TEXT NOT NULL,
  "chapterId" TEXT,
  "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "localHour" INTEGER,
  "localDay" TEXT,
  "words" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "WritingActivity_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "WritingActivity_userId_at_idx" ON "WritingActivity"("userId", "at");
CREATE INDEX IF NOT EXISTS "WritingActivity_storyId_idx" ON "WritingActivity"("storyId");
CREATE INDEX IF NOT EXISTS "WritingActivity_chapterId_idx" ON "WritingActivity"("chapterId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WritingActivity_userId_fkey') THEN
    ALTER TABLE "WritingActivity" ADD CONSTRAINT "WritingActivity_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WritingActivity_storyId_fkey') THEN
    ALTER TABLE "WritingActivity" ADD CONSTRAINT "WritingActivity_storyId_fkey"
      FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WritingActivity_chapterId_fkey') THEN
    ALTER TABLE "WritingActivity" ADD CONSTRAINT "WritingActivity_chapterId_fkey"
      FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

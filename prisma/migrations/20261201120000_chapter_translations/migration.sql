-- Traduction automatique des chapitres. Additif et idempotent.
ALTER TABLE "Story" ADD COLUMN IF NOT EXISTS "allowTranslation" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "ChapterTranslation" (
    "id" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,
    "lang" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChapterTranslation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ChapterTranslation_chapterId_lang_key" ON "ChapterTranslation"("chapterId", "lang");
CREATE INDEX IF NOT EXISTS "ChapterTranslation_chapterId_idx" ON "ChapterTranslation"("chapterId");

DO $$ BEGIN
  ALTER TABLE "ChapterTranslation" ADD CONSTRAINT "ChapterTranslation_chapterId_fkey"
    FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

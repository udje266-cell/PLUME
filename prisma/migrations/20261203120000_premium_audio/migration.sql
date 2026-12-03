-- Voix premium pre-generees (Kaggle + Cloudinary). Additif et idempotent.
CREATE TABLE IF NOT EXISTS "PremiumAudio" (
    "id" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,
    "voice" TEXT NOT NULL,
    "lang" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "durationSec" DOUBLE PRECISION NOT NULL,
    "paragraphOffsets" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PremiumAudio_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PremiumAudio_chapterId_voice_lang_key" ON "PremiumAudio"("chapterId", "voice", "lang");
DO $$ BEGIN
  ALTER TABLE "PremiumAudio" ADD CONSTRAINT "PremiumAudio_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

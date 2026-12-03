-- Demandes de narration par les lecteurs (file prioritaire Kaggle). Additif et idempotent.
CREATE TABLE IF NOT EXISTS "PremiumAudioRequest" (
    "id" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,
    "voice" TEXT NOT NULL,
    "lang" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastRequestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PremiumAudioRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PremiumAudioRequest_chapterId_voice_lang_key" ON "PremiumAudioRequest"("chapterId", "voice", "lang");
CREATE INDEX IF NOT EXISTS "PremiumAudioRequest_createdAt_idx" ON "PremiumAudioRequest"("createdAt");
DO $$ BEGIN
  ALTER TABLE "PremiumAudioRequest" ADD CONSTRAINT "PremiumAudioRequest_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

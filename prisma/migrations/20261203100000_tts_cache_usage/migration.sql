-- Voix naturelle (Google Cloud TTS) : cache audio + compteur mensuel. Additif et idempotent.
CREATE TABLE IF NOT EXISTS "TtsAudio" (
    "key" TEXT NOT NULL,
    "voice" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "audio" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TtsAudio_pkey" PRIMARY KEY ("key")
);
CREATE INDEX IF NOT EXISTS "TtsAudio_lastUsedAt_idx" ON "TtsAudio"("lastUsedAt");

CREATE TABLE IF NOT EXISTS "TtsUsage" (
    "provider" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "chars" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "TtsUsage_pkey" PRIMARY KEY ("provider", "month")
);

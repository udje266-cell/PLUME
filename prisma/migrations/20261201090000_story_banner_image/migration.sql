-- Image de banniere large optionnelle pour les histoires. Additif, idempotent.
ALTER TABLE "Story" ADD COLUMN IF NOT EXISTS "bannerImage" TEXT;

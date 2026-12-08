-- Licence de l'oeuvre (droits d'auteur). Additif et idempotent : les oeuvres existantes sont "Tous droits reserves".
ALTER TABLE "Story" ADD COLUMN IF NOT EXISTS "license" TEXT NOT NULL DEFAULT 'ALL_RIGHTS_RESERVED';

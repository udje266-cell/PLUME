-- Reglage « afficher la vitrine de trophees » stocke cote serveur (etait
-- seulement en localStorage). Additive et idempotente.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "showcaseEnabled" BOOLEAN NOT NULL DEFAULT true;

-- Inscription terminee (type de compte choisi). Additive et idempotente.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "signupCompleted" BOOLEAN NOT NULL DEFAULT true;

-- Comptes crees via Google (sans mot de passe) qui n'ont jamais choisi de role :
-- on leur proposera une fois l'etape « type de compte ».
UPDATE "User" SET "signupCompleted" = false
WHERE "googleId" IS NOT NULL
  AND "passwordHash" IS NULL
  AND "hasChangedRole" = false
  AND "role" = 'Lecteur';

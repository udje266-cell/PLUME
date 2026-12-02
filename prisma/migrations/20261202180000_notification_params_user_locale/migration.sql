-- Notifications traduites : modele de texte + langue preferee. Additive et idempotente.
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "params" JSONB;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "locale" TEXT;

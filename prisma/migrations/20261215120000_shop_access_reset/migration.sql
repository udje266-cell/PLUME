-- Le bonus de decouverte est memorise a part (jamais verse deux fois).
ALTER TABLE "User" ADD COLUMN "shopBonusAt" TIMESTAMP(3);
UPDATE "User" SET "shopBonusAt" = "shopDiscoveredAt" WHERE "shopDiscoveredAt" IS NOT NULL;
-- Remise a zero de l'acces a la boutique pour tous les comptes : le secret
-- est a refaire depuis le debut (les Plumes et objets ne bougent pas).
UPDATE "User" SET "shopDiscoveredAt" = NULL, "secretTapsAt" = NULL;

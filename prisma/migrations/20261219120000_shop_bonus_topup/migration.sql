-- Le bonus de decouverte de la boutique passe de 5 000 a 10 000 Plumes :
-- les comptes qui l'ont deja recu (5 000) recoivent les 5 000 de difference.
-- Migration jouee une seule fois.
UPDATE "User" SET "plumes" = "plumes" + 5000 WHERE "shopBonusAt" IS NOT NULL;

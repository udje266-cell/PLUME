-- Boutique videe (articles refaits plus tard) : on retire les possessions
-- et les cosmetiques equipes, y compris les bannieres de commentaire achetees.
DELETE FROM "UserItem";
UPDATE "User" SET "equipped" = '{}'::jsonb WHERE "equipped"::text <> '{}';
UPDATE "User" SET "commentBanner" = NULL
WHERE "commentBanner" IN ('banner_forest', 'banner_ocean', 'banner_golden_library', 'banner_owl', 'banner_library', 'banner_dragon', 'banner_cat', 'banner_fox');

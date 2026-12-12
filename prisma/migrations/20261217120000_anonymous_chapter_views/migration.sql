-- Publication anonyme + lectures comptees par chapitre et par lecteur.

ALTER TABLE "Story" ADD COLUMN IF NOT EXISTS "isAnonymous" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "ChapterView" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChapterView_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ChapterView_userId_chapterId_key" ON "ChapterView"("userId", "chapterId");
CREATE INDEX IF NOT EXISTS "ChapterView_storyId_idx" ON "ChapterView"("storyId");
ALTER TABLE "ChapterView" ADD CONSTRAINT "ChapterView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChapterView" ADD CONSTRAINT "ChapterView_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChapterView" ADD CONSTRAINT "ChapterView_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Reprise de l'historique : chaque chapitre deja ouvert (historique de
-- lecture) ou lu jusqu'au bout compte une fois par lecteur, jamais l'auteur.
INSERT INTO "ChapterView" ("id", "userId", "storyId", "chapterId", "createdAt")
SELECT 'cv_' || md5(src."userId" || ':' || src."chapterId"), src."userId", c."storyId", src."chapterId", MIN(src."createdAt")
FROM (
    SELECT "userId", "chapterId", "createdAt" FROM "ReadingHistory" WHERE "chapterId" IS NOT NULL
    UNION ALL
    SELECT "userId", "chapterId", "createdAt" FROM "ChapterRead"
) AS src
JOIN "Chapter" c ON c."id" = src."chapterId"
JOIN "Story" s ON s."id" = c."storyId"
JOIN "User" u ON u."id" = src."userId"
WHERE src."userId" <> s."authorId"
GROUP BY src."userId", src."chapterId", c."storyId"
ON CONFLICT DO NOTHING;

-- Le compteur affiche ne baisse jamais : il prend la plus grande des deux valeurs.
UPDATE "Story" s
SET "reads" = GREATEST(s."reads", v.cnt)
FROM (SELECT "storyId", COUNT(*)::int AS cnt FROM "ChapterView" GROUP BY "storyId") v
WHERE v."storyId" = s."id";

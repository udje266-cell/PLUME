-- « J'aime » par chapitre : un par lecteur et par chapitre (jamais l'auteur).

ALTER TABLE "Chapter" ADD COLUMN IF NOT EXISTS "likes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Story" ADD COLUMN IF NOT EXISTS "chapterLikes" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "ChapterLike" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChapterLike_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ChapterLike_userId_chapterId_key" ON "ChapterLike"("userId", "chapterId");
CREATE INDEX IF NOT EXISTS "ChapterLike_storyId_idx" ON "ChapterLike"("storyId");
ALTER TABLE "ChapterLike" ADD CONSTRAINT "ChapterLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChapterLike" ADD CONSTRAINT "ChapterLike_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChapterLike" ADD CONSTRAINT "ChapterLike_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

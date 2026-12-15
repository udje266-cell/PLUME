-- Annonce des chapitres programmes et demandes « Me prevenir ».
ALTER TABLE "Chapter" ADD COLUMN "announced" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Chapter" ADD COLUMN "teaser" TEXT;
ALTER TABLE "Chapter" ADD COLUMN "hideTitle" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "ChapterReminder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChapterReminder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ChapterReminder_userId_chapterId_key" ON "ChapterReminder"("userId", "chapterId");
CREATE INDEX "ChapterReminder_chapterId_idx" ON "ChapterReminder"("chapterId");

ALTER TABLE "ChapterReminder" ADD CONSTRAINT "ChapterReminder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChapterReminder" ADD CONSTRAINT "ChapterReminder_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

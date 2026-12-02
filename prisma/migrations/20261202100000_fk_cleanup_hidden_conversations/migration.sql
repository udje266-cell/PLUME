-- Cles etrangeres manquantes (RGPD : effacement complet a la suppression d'un
-- compte ou d'une oeuvre) + suppression de conversation « pour moi » + date de
-- derniere modification du texte d'un chapitre.
-- Migration additive et idempotente (modele : 20260718100000_chapterread_fk) :
-- purge des orphelins existants AVANT l'ajout des contraintes.

-- 1) Colonne Chapter.contentUpdatedAt
ALTER TABLE "Chapter" ADD COLUMN IF NOT EXISTS "contentUpdatedAt" TIMESTAMP(3);

-- 2) Table ConversationHidden
CREATE TABLE IF NOT EXISTS "ConversationHidden" (
    "userId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "hiddenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ConversationHidden_pkey" PRIMARY KEY ("userId","conversationId")
);
CREATE INDEX IF NOT EXISTS "ConversationHidden_conversationId_idx" ON "ConversationHidden"("conversationId");

-- 3) Purge des orphelins
UPDATE "ReadingEvent" t SET "chapterId" = NULL
WHERE t."chapterId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Chapter" c WHERE c."id" = t."chapterId");

DELETE FROM "ReadingEvent" t WHERE NOT EXISTS (SELECT 1 FROM "User" r WHERE r."id" = t."userId");
DELETE FROM "ReadingEvent" t WHERE NOT EXISTS (SELECT 1 FROM "Story" r WHERE r."id" = t."storyId");
DELETE FROM "StoryStats" t WHERE NOT EXISTS (SELECT 1 FROM "Story" r WHERE r."id" = t."storyId");
DELETE FROM "StoryContentAI" t WHERE NOT EXISTS (SELECT 1 FROM "Story" r WHERE r."id" = t."storyId");
DELETE FROM "TrustScore" t WHERE NOT EXISTS (SELECT 1 FROM "User" r WHERE r."id" = t."userId");
DELETE FROM "PassageNote" t WHERE NOT EXISTS (SELECT 1 FROM "User" r WHERE r."id" = t."userId");
DELETE FROM "PassageNote" t WHERE NOT EXISTS (SELECT 1 FROM "Story" r WHERE r."id" = t."storyId");
DELETE FROM "PassageNote" t WHERE NOT EXISTS (SELECT 1 FROM "Chapter" r WHERE r."id" = t."chapterId");
DELETE FROM "GroupPollVote" t WHERE NOT EXISTS (SELECT 1 FROM "GroupMessage" r WHERE r."id" = t."messageId");
DELETE FROM "GroupPollVote" t WHERE NOT EXISTS (SELECT 1 FROM "User" r WHERE r."id" = t."userId");
DELETE FROM "PassageLike" t WHERE NOT EXISTS (SELECT 1 FROM "User" r WHERE r."id" = t."userId");
DELETE FROM "PassageLike" t WHERE NOT EXISTS (SELECT 1 FROM "Story" r WHERE r."id" = t."storyId");
DELETE FROM "PassageLike" t WHERE NOT EXISTS (SELECT 1 FROM "Chapter" r WHERE r."id" = t."chapterId");
DELETE FROM "StoryReport" t WHERE NOT EXISTS (SELECT 1 FROM "User" r WHERE r."id" = t."reporterId");
DELETE FROM "StoryReport" t WHERE NOT EXISTS (SELECT 1 FROM "Story" r WHERE r."id" = t."storyId");

-- 4) Contraintes
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ReadingEvent_userId_fkey') THEN
    ALTER TABLE "ReadingEvent" ADD CONSTRAINT "ReadingEvent_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ReadingEvent_storyId_fkey') THEN
    ALTER TABLE "ReadingEvent" ADD CONSTRAINT "ReadingEvent_storyId_fkey"
      FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ReadingEvent_chapterId_fkey') THEN
    ALTER TABLE "ReadingEvent" ADD CONSTRAINT "ReadingEvent_chapterId_fkey"
      FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StoryStats_storyId_fkey') THEN
    ALTER TABLE "StoryStats" ADD CONSTRAINT "StoryStats_storyId_fkey"
      FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StoryContentAI_storyId_fkey') THEN
    ALTER TABLE "StoryContentAI" ADD CONSTRAINT "StoryContentAI_storyId_fkey"
      FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TrustScore_userId_fkey') THEN
    ALTER TABLE "TrustScore" ADD CONSTRAINT "TrustScore_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PassageNote_userId_fkey') THEN
    ALTER TABLE "PassageNote" ADD CONSTRAINT "PassageNote_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PassageNote_storyId_fkey') THEN
    ALTER TABLE "PassageNote" ADD CONSTRAINT "PassageNote_storyId_fkey"
      FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PassageNote_chapterId_fkey') THEN
    ALTER TABLE "PassageNote" ADD CONSTRAINT "PassageNote_chapterId_fkey"
      FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupPollVote_messageId_fkey') THEN
    ALTER TABLE "GroupPollVote" ADD CONSTRAINT "GroupPollVote_messageId_fkey"
      FOREIGN KEY ("messageId") REFERENCES "GroupMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupPollVote_userId_fkey') THEN
    ALTER TABLE "GroupPollVote" ADD CONSTRAINT "GroupPollVote_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PassageLike_userId_fkey') THEN
    ALTER TABLE "PassageLike" ADD CONSTRAINT "PassageLike_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PassageLike_storyId_fkey') THEN
    ALTER TABLE "PassageLike" ADD CONSTRAINT "PassageLike_storyId_fkey"
      FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PassageLike_chapterId_fkey') THEN
    ALTER TABLE "PassageLike" ADD CONSTRAINT "PassageLike_chapterId_fkey"
      FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StoryReport_reporterId_fkey') THEN
    ALTER TABLE "StoryReport" ADD CONSTRAINT "StoryReport_reporterId_fkey"
      FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StoryReport_storyId_fkey') THEN
    ALTER TABLE "StoryReport" ADD CONSTRAINT "StoryReport_storyId_fkey"
      FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ConversationHidden_userId_fkey') THEN
    ALTER TABLE "ConversationHidden" ADD CONSTRAINT "ConversationHidden_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ConversationHidden_conversationId_fkey') THEN
    ALTER TABLE "ConversationHidden" ADD CONSTRAINT "ConversationHidden_conversationId_fkey"
      FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

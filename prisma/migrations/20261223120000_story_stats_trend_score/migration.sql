-- Tendance reelle (activite recente ponderee), recalculee chaque heure.
ALTER TABLE "StoryStats" ADD COLUMN "trendScore" DOUBLE PRECISION NOT NULL DEFAULT 0;

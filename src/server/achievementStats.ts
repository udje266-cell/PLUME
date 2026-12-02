import { Prisma } from '@prisma/client';

/**
 * Statistiques REELLES d'auteur servant aux succes qui ne se deduisent pas des
 * seules oeuvres chargees cote client (abonnes, commentaires recus, horaires
 * d'ecriture...). Tout est agrege en SQL : seuls des compteurs et la liste des
 * jours actifs distincts (quelques centaines de lignes au plus) remontent.
 *
 * Une « session d'ecriture » est approximee par un horodatage d'ecriture
 * connu : creation d'histoire, creation / publication / derniere modification
 * du texte d'un chapitre (contentUpdatedAt), UNION le journal WritingActivity
 * (alimente depuis son introduction) : les comptes anciens gardent ainsi leur
 * historique approxime, les nouvelles sessions sont toutes comptees.
 */
export interface AuthorActivityStats {
  followersCount: number;
  commentsReceived: number;
  /** Lecteurs DISTINCTS ayant reagi (j'aime sur l'oeuvre ou sur un passage). */
  reactorsCount: number;
  storiesWithCover: number;
  storiesWithSummary: number;
  /** Max d'oeuvres distinctes travaillees au cours d'un meme mois. */
  concurrentStories: number;
  writingDays: number;
  longestWritingStreak: number;
  /** Jours (locaux) avec une ecriture avant 9 h. */
  morningSessions: number;
  /** Jours (locaux) avec une ecriture a partir de 22 h. */
  nightSessions: number;
}

export const EMPTY_AUTHOR_ACTIVITY: AuthorActivityStats = {
  followersCount: 0,
  commentsReceived: 0,
  reactorsCount: 0,
  storiesWithCover: 0,
  storiesWithSummary: 0,
  concurrentStories: 0,
  writingDays: 0,
  longestWritingStreak: 0,
  morningSessions: 0,
  nightSessions: 0,
};

const MORNING_END_HOUR = 9;
const NIGHT_START_HOUR = 22;
const DAY_MS = 86_400_000;

/** Fuseau IANA valide (ex. « Europe/Paris »), sinon UTC. */
export function normalizeTimeZone(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(value)) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return value;
  } catch {
    return 'UTC';
  }
}

/** Plus longue suite de jours consecutifs dans une liste de dates YYYY-MM-DD. */
export function longestConsecutiveStreak(days: readonly string[]): number {
  const sorted = [...new Set(days)]
    .map((d) => Date.parse(`${d}T00:00:00Z`))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  let best = 0;
  let current = 0;
  let previous: number | null = null;
  for (const day of sorted) {
    current = previous !== null && day - previous === DAY_MS ? current + 1 : 1;
    best = Math.max(best, current);
    previous = day;
  }
  return best;
}

type RawClient = { $queryRaw: <T = unknown>(query: Prisma.Sql) => Promise<T> };

const toNumber = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Horodatages d'ecriture de l'auteur, convertis en heure locale `tz`. */
function writingEventsCte(userId: string, tz: string): Prisma.Sql {
  return Prisma.sql`
    WITH ev AS (
      SELECT s."createdAt" AS t, s."id" AS sid FROM "Story" s WHERE s."authorId" = ${userId}
      UNION ALL
      SELECT c."createdAt", c."storyId" FROM "Chapter" c JOIN "Story" s ON s."id" = c."storyId" WHERE s."authorId" = ${userId}
      UNION ALL
      SELECT c."contentUpdatedAt", c."storyId" FROM "Chapter" c JOIN "Story" s ON s."id" = c."storyId"
        WHERE s."authorId" = ${userId} AND c."contentUpdatedAt" IS NOT NULL
      UNION ALL
      SELECT c."publishedAt", c."storyId" FROM "Chapter" c JOIN "Story" s ON s."id" = c."storyId"
        WHERE s."authorId" = ${userId} AND c."publishedAt" IS NOT NULL
    ),
    loc AS (
      SELECT ((t AT TIME ZONE 'UTC') AT TIME ZONE ${tz})::date AS d,
             EXTRACT(HOUR FROM ((t AT TIME ZONE 'UTC') AT TIME ZONE ${tz}))::int AS h, sid FROM ev
      UNION ALL
      -- Journal d'activite : heure/jour locaux figes a l'ecriture (fuseau de
      -- l'appareil) ; repli sur le fuseau demande pour les valeurs absentes.
      SELECT COALESCE(
               CASE WHEN w."localDay" ~ '^\d{4}-\d{2}-\d{2}$' THEN w."localDay"::date END,
               ((w."at" AT TIME ZONE 'UTC') AT TIME ZONE ${tz})::date),
             COALESCE(w."localHour", EXTRACT(HOUR FROM ((w."at" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}))::int),
             w."storyId"
        FROM "WritingActivity" w WHERE w."userId" = ${userId}
    )`;
}

export async function computeAuthorActivityStats(
  db: RawClient,
  userId: string,
  timeZone: string = 'UTC',
): Promise<AuthorActivityStats> {
  const tz = normalizeTimeZone(timeZone);
  const [counts] = await db.$queryRaw<Array<Record<string, unknown>>>(Prisma.sql`
    SELECT
      (SELECT COUNT(*) FROM "Follow" f WHERE f."followingId" = ${userId}) AS "followersCount",
      (SELECT COUNT(*) FROM "Comment" cm JOIN "Story" s ON s."id" = cm."storyId"
        WHERE s."authorId" = ${userId} AND cm."userId" <> ${userId}) AS "commentsReceived",
      (SELECT COUNT(DISTINCT r.u) FROM (
        SELECT l."userId" AS u FROM "StoryLike" l JOIN "Story" s ON s."id" = l."storyId" WHERE s."authorId" = ${userId}
        UNION
        SELECT p."userId" FROM "PassageLike" p JOIN "Story" s ON s."id" = p."storyId" WHERE s."authorId" = ${userId}
      ) r WHERE r.u <> ${userId}) AS "reactorsCount",
      (SELECT COUNT(*) FROM "Story" s WHERE s."authorId" = ${userId}
        AND s."cover" IS NOT NULL AND btrim(s."cover") <> '') AS "storiesWithCover",
      (SELECT COUNT(*) FROM "Story" s WHERE s."authorId" = ${userId}
        AND btrim(s."description") <> '') AS "storiesWithSummary"`);

  const [timing] = await db.$queryRaw<Array<Record<string, unknown>>>(Prisma.sql`
    ${writingEventsCte(userId, tz)}
    SELECT
      (SELECT COUNT(DISTINCT d) FROM loc WHERE h < ${MORNING_END_HOUR}) AS "morningSessions",
      (SELECT COUNT(DISTINCT d) FROM loc WHERE h >= ${NIGHT_START_HOUR}) AS "nightSessions",
      (SELECT COALESCE(MAX(n), 0) FROM (
        SELECT COUNT(DISTINCT sid) AS n FROM loc GROUP BY date_trunc('month', d)
      ) m) AS "concurrentStories"`);

  const dayRows = await db.$queryRaw<Array<{ d: string }>>(Prisma.sql`
    ${writingEventsCte(userId, tz)}
    SELECT DISTINCT to_char(d, 'YYYY-MM-DD') AS d FROM loc`);
  const days = (dayRows || []).map((r) => String(r.d));

  return {
    followersCount: toNumber(counts?.followersCount),
    commentsReceived: toNumber(counts?.commentsReceived),
    reactorsCount: toNumber(counts?.reactorsCount),
    storiesWithCover: toNumber(counts?.storiesWithCover),
    storiesWithSummary: toNumber(counts?.storiesWithSummary),
    concurrentStories: toNumber(timing?.concurrentStories),
    morningSessions: toNumber(timing?.morningSessions),
    nightSessions: toNumber(timing?.nightSessions),
    writingDays: days.length,
    longestWritingStreak: longestConsecutiveStreak(days),
  };
}

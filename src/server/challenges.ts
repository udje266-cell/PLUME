/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * DEFIS QUOTIDIENS ET HEBDOMADAIRES (serveur). La progression est calculee
 * depuis les donnees reelles (lectures completes, commentaires, mots ecrits...),
 * jamais envoyee par le client. Les jours et semaines sont en UTC.
 */

import { prisma } from './prisma';

export type ChallengePeriod = 'day' | 'week';
type Metric = 'chaptersRead' | 'longComments' | 'likesGiven' | 'wordsWritten' | 'favoritesAdded' | 'follows' | 'storiesFinished' | 'chaptersPublished' | 'loginDays';

export interface ChallengeDef {
  id: string;
  period: ChallengePeriod;
  metric: Metric;
  target: number;
  reward: number;
  /** Reserve aux comptes qui peuvent ecrire. */
  writer?: boolean;
  /** Longueur minimale d'un commentaire (metric longComments). */
  minChars?: number;
}

/** Recompenses : 40 Plumes par defi du jour, 140 par defi de la semaine. */
export const DAILY_REWARD = 40;
export const WEEKLY_REWARD = 140;

export const DAILY_POOL: ChallengeDef[] = [
  { id: 'd_read2', period: 'day', metric: 'chaptersRead', target: 2, reward: DAILY_REWARD },
  { id: 'd_read4', period: 'day', metric: 'chaptersRead', target: 4, reward: DAILY_REWARD },
  { id: 'd_comment', period: 'day', metric: 'longComments', target: 1, reward: DAILY_REWARD, minChars: 50 },
  { id: 'd_comment2', period: 'day', metric: 'longComments', target: 2, reward: DAILY_REWARD, minChars: 30 },
  { id: 'd_like3', period: 'day', metric: 'likesGiven', target: 3, reward: DAILY_REWARD },
  { id: 'd_like5', period: 'day', metric: 'likesGiven', target: 5, reward: DAILY_REWARD },
  { id: 'd_fav', period: 'day', metric: 'favoritesAdded', target: 1, reward: DAILY_REWARD },
  { id: 'd_follow', period: 'day', metric: 'follows', target: 1, reward: DAILY_REWARD },
  { id: 'd_write300', period: 'day', metric: 'wordsWritten', target: 300, reward: DAILY_REWARD, writer: true },
  { id: 'd_write600', period: 'day', metric: 'wordsWritten', target: 600, reward: DAILY_REWARD, writer: true },
];

// Defis de la semaine : bien plus longs que ceux du jour (un lecteur en a
// toujours 10, un auteur pioche aussi dans les defis d'ecriture).
export const WEEKLY_POOL: ChallengeDef[] = [
  { id: 'w_finish', period: 'week', metric: 'storiesFinished', target: 1, reward: WEEKLY_REWARD },
  { id: 'w_finish2', period: 'week', metric: 'storiesFinished', target: 2, reward: WEEKLY_REWARD },
  { id: 'w_read15', period: 'week', metric: 'chaptersRead', target: 15, reward: WEEKLY_REWARD },
  { id: 'w_read30', period: 'week', metric: 'chaptersRead', target: 30, reward: WEEKLY_REWARD },
  { id: 'w_read50', period: 'week', metric: 'chaptersRead', target: 50, reward: WEEKLY_REWARD },
  { id: 'w_comments5', period: 'week', metric: 'longComments', target: 5, reward: WEEKLY_REWARD, minChars: 100 },
  { id: 'w_comments10', period: 'week', metric: 'longComments', target: 10, reward: WEEKLY_REWARD, minChars: 50 },
  { id: 'w_likes15', period: 'week', metric: 'likesGiven', target: 15, reward: WEEKLY_REWARD },
  { id: 'w_favs5', period: 'week', metric: 'favoritesAdded', target: 5, reward: WEEKLY_REWARD },
  { id: 'w_follows3', period: 'week', metric: 'follows', target: 3, reward: WEEKLY_REWARD },
  { id: 'w_write2000', period: 'week', metric: 'wordsWritten', target: 2000, reward: WEEKLY_REWARD, writer: true },
  { id: 'w_write5000', period: 'week', metric: 'wordsWritten', target: 5000, reward: WEEKLY_REWARD, writer: true },
  { id: 'w_publish2', period: 'week', metric: 'chaptersPublished', target: 2, reward: WEEKLY_REWARD, writer: true },
  { id: 'w_publish4', period: 'week', metric: 'chaptersPublished', target: 4, reward: WEEKLY_REWARD, writer: true },
];

/**
 * Defis de connexion : toujours presents, en plus des defis tires au sort.
 * Hors serie hebdomadaire et hors Collection d'or (identifiants sans d_/w_).
 */
export const LOGIN_DAILY: ChallengeDef = { id: 'login_day', period: 'day', metric: 'loginDays', target: 1, reward: DAILY_REWARD };
export const LOGIN_WEEKLY: ChallengeDef = { id: 'login_week', period: 'week', metric: 'loginDays', target: 5, reward: WEEKLY_REWARD };
export const LOGIN_CHALLENGE_IDS = [LOGIN_DAILY.id, LOGIN_WEEKLY.id];

export const DAILY_COUNT = 5;
export const WEEKLY_COUNT = 10;
export const STREAK_WEEKS = 4;
export const STREAK_BONUS = 500;

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const EPOCH_MONDAY = Date.UTC(2024, 0, 1);

export function dayKey(now: number): string { return new Date(now).toISOString().slice(0, 10); }
export function weekNumber(now: number): number { return Math.floor((now - EPOCH_MONDAY) / WEEK_MS); }
export function weekKey(now: number): string { return `w${weekNumber(now)}`; }
function dayStart(now: number): Date { const d = new Date(now); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); }
function weekStart(now: number): Date { return new Date(EPOCH_MONDAY + weekNumber(now) * WEEK_MS); }

/** Hachage deterministe (meme tirage pour tous les membres le meme jour). */
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

function pick<T>(pool: T[], n: number, seed: string): T[] {
  const rand = seeded(seed);
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
  return copy.slice(0, n);
}

/** Defis actifs pour un membre (les lecteurs n'ont pas de defis d'ecriture). */
export function activeChallenges(now: number, canWrite: boolean): { daily: ChallengeDef[]; weekly: ChallengeDef[] } {
  const dPool = DAILY_POOL.filter((c) => canWrite || !c.writer);
  const wPool = WEEKLY_POOL.filter((c) => canWrite || !c.writer);
  // Le defi de connexion du jour en tete ; celui de la semaine en fin de liste
  // (`weekly[0]` reste un defi tire au sort pour les anciennes versions).
  return {
    daily: [LOGIN_DAILY, ...pick(dPool, DAILY_COUNT, `d${dayKey(now)}`)],
    weekly: [...pick(wPool, WEEKLY_COUNT, `w${weekKey(now)}`), LOGIN_WEEKLY],
  };
}

/** Progression reelle d'un defi sur sa periode. */
export async function challengeProgress(userId: string, def: ChallengeDef, now: number): Promise<number> {
  const since = def.period === 'day' ? dayStart(now) : weekStart(now);
  const range = { gte: since };
  switch (def.metric) {
    case 'chaptersRead':
      return prisma.chapterRead.count({ where: { userId, createdAt: range, story: { authorId: { not: userId } } } });
    case 'longComments': {
      const rows = await prisma.comment.findMany({ where: { userId, createdAt: range }, select: { content: true }, take: 200 });
      return rows.filter((r) => (r.content || '').trim().length >= (def.minChars || 1)).length;
    }
    case 'likesGiven':
      return prisma.storyLike.count({ where: { userId, createdAt: range, story: { authorId: { not: userId } } } });
    case 'favoritesAdded':
      return prisma.favorite.count({ where: { userId, createdAt: range, story: { authorId: { not: userId } } } });
    case 'follows':
      return prisma.follow.count({ where: { followerId: userId, createdAt: range } });
    case 'wordsWritten': {
      const agg = await prisma.writingActivity.aggregate({ where: { userId, at: range }, _sum: { words: true } });
      return agg._sum.words || 0;
    }
    case 'chaptersPublished':
      return prisma.chapter.count({ where: { story: { authorId: userId }, isPublished: true, publishedAt: range } });
    case 'storiesFinished': {
      const reads = await prisma.chapterRead.findMany({ where: { userId, createdAt: range, story: { authorId: { not: userId } } }, select: { storyId: true, chapterId: true }, take: 500 });
      if (!reads.length) return 0;
      const ids = Array.from(new Set(reads.map((r) => r.storyId)));
      const lasts = await prisma.chapter.findMany({ where: { storyId: { in: ids }, isPublished: true }, orderBy: { order: 'desc' }, distinct: ['storyId'], select: { id: true } });
      const lastIds = new Set(lasts.map((c) => c.id));
      return new Set(reads.filter((r) => lastIds.has(r.chapterId)).map((r) => r.storyId)).size;
    }
    case 'loginDays':
      return prisma.loginDay.count({ where: { userId, day: { gte: dayKey(since.getTime()) } } });
    default:
      return 0;
  }
}

/** Nombre de defis possibles dans le mois (5 par jour + 10 par semaine commencee dans le mois, hors connexion). */
export function monthlyChallengeTotal(year: number, month: number): number {
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  let weeks = 0;
  for (let d = 1; d <= days; d++) if (new Date(Date.UTC(year, month, d)).getUTCDay() === 1) weeks += 1;
  return days * DAILY_COUNT + weeks * WEEKLY_COUNT;
}

/** Plus de la moitie des defis du mois reussis ? (Collection d'or) */
export function monthlyUnlocked(claimed: number, total: number): boolean {
  return total > 0 && claimed * 2 > total;
}

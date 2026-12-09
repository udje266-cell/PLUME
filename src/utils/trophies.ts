/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * TROPHEES A PALIERS : remplace l'ancienne liste de 225 succes « de
 * remplissage » (un succes par seuil) par ~24 trophees thematiques, chacun a
 * 1 a 3 paliers (bronze -> argent -> or) avec une progression visible.
 * Calcule uniquement a partir des statistiques reelles (UserStats).
 */

import i18n from '../i18n';
import type { UserStats } from './achievements';

export type TrophyTier = 'bronze' | 'silver' | 'gold';
export type TrophyTheme = 'reading' | 'community' | 'writing' | 'audience' | 'routine';
export type TrophyCategory = 'reader' | 'author';

export interface TrophyDef {
  key: string;
  category: TrophyCategory;
  theme: TrophyTheme;
  stat: keyof UserStats;
  /** Seuils croissants ; le palier d'un seuil = TIERS[nb seuils - longueur + index]. */
  thresholds: number[];
}

export interface Trophy {
  /** Identifiant stable (stocke dans la vitrine du profil). */
  id: string;
  key: string;
  category: TrophyCategory;
  theme: TrophyTheme;
  title: string;
  /** Palier atteint (null = verrouille). */
  tier: TrophyTier | null;
  /** Palier suivant a viser (null = trophee termine). */
  nextTier: TrophyTier | null;
  value: number;
  /** Seuil du palier suivant (ou du dernier si termine). */
  target: number;
  /** Progression vers le palier suivant, 0..1 (1 si termine). */
  progress: number;
  /** Ce qui a ete accompli (palier atteint), sinon le premier objectif. */
  desc: string;
  /** Objectif du palier suivant (= desc si termine). */
  goalDesc: string;
  /** Description d'ambiance, sans objectif chiffre (trophee verrouille). */
  hint: string;
  /** Tous les paliers du trophee, avec leur seuil. */
  steps: Array<{ tier: TrophyTier; threshold: number; reached: boolean }>;
}

export const TIER_ORDER: TrophyTier[] = ['bronze', 'silver', 'gold'];

/** Un trophee a moins de 3 paliers termine toujours en « or ». */
export function tiersFor(count: number): TrophyTier[] {
  return TIER_ORDER.slice(TIER_ORDER.length - count);
}

export const TROPHY_DEFS: TrophyDef[] = [
  // ── LECTEUR ──
  { key: 'firstPage', category: 'reader', theme: 'reading', stat: 'chaptersRead', thresholds: [1] },
  { key: 'pageEater', category: 'reader', theme: 'reading', stat: 'chaptersRead', thresholds: [10, 50, 200] },
  { key: 'theEnd', category: 'reader', theme: 'reading', stat: 'completedReadCycles', thresholds: [1, 3, 10] },
  { key: 'genreExplorer', category: 'reader', theme: 'reading', stat: 'genresReadCount', thresholds: [2, 4, 6] },
  { key: 'critic', category: 'reader', theme: 'community', stat: 'commentsPosted', thresholds: [1, 10, 50] },
  { key: 'starSower', category: 'reader', theme: 'community', stat: 'likesGiven', thresholds: [5, 30, 100] },
  { key: 'collector', category: 'reader', theme: 'community', stat: 'favoritesAdded', thresholds: [1, 5, 15] },
  { key: 'loyalReader', category: 'reader', theme: 'community', stat: 'authorsFollowedCount', thresholds: [1, 5, 10] },
  { key: 'regular', category: 'reader', theme: 'routine', stat: 'activeDays', thresholds: [3, 15, 60] },
  // ── AUTEUR ──
  { key: 'published', category: 'author', theme: 'writing', stat: 'chaptersPublished', thresholds: [1, 10, 50] },
  { key: 'endlessInk', category: 'author', theme: 'writing', stat: 'wordsWritten', thresholds: [1000, 10000, 50000] },
  { key: 'worldBuilder', category: 'author', theme: 'writing', stat: 'storiesCreated', thresholds: [1, 3, 6] },
  { key: 'coverArt', category: 'author', theme: 'writing', stat: 'storiesWithCover', thresholds: [1, 3, 5] },
  { key: 'hook', category: 'author', theme: 'writing', stat: 'storiesWithSummary', thresholds: [1] },
  { key: 'juggler', category: 'author', theme: 'writing', stat: 'concurrentStories', thresholds: [2, 3, 5] },
  { key: 'readAgain', category: 'author', theme: 'audience', stat: 'viewsReceived', thresholds: [10, 250, 2000] },
  { key: 'heartsWon', category: 'author', theme: 'audience', stat: 'likesReceived', thresholds: [1, 25, 200] },
  { key: 'innerCircle', category: 'author', theme: 'audience', stat: 'followersCount', thresholds: [1, 25, 100] },
  { key: 'debates', category: 'author', theme: 'audience', stat: 'commentsReceived', thresholds: [1, 20, 100] },
  { key: 'carryingVoice', category: 'author', theme: 'audience', stat: 'reactorsCount', thresholds: [5, 50, 250] },
  { key: 'ritual', category: 'author', theme: 'routine', stat: 'writingDays', thresholds: [3, 20, 60] },
  { key: 'streak', category: 'author', theme: 'routine', stat: 'longestWritingStreak', thresholds: [2, 7, 30] },
  { key: 'dawn', category: 'author', theme: 'routine', stat: 'morningSessions', thresholds: [1, 10] },
  { key: 'midnight', category: 'author', theme: 'routine', stat: 'nightSessions', thresholds: [1, 10] },
];

export const trophyId = (key: string): string => `t_${key}`;

const tr = (key: string, options?: Record<string, unknown>): string =>
  String(i18n.t(key, { ns: 'achievements', ...options }));

/** Evalue un trophee a partir des statistiques. */
export function evaluateTrophy(def: TrophyDef, stats: Partial<UserStats>, allUnlocked = false): Trophy {
  const raw = Number(stats[def.stat]) || 0;
  const last = def.thresholds[def.thresholds.length - 1];
  const value = allUnlocked ? Math.max(raw, last) : raw;
  const tiers = tiersFor(def.thresholds.length);
  let reachedIdx = -1;
  def.thresholds.forEach((th, i) => { if (value >= th) reachedIdx = i; });
  const tier = reachedIdx >= 0 ? tiers[reachedIdx] : null;
  const done = reachedIdx === def.thresholds.length - 1;
  const nextIdx = done ? reachedIdx : reachedIdx + 1;
  const target = def.thresholds[nextIdx];
  const floor = reachedIdx >= 0 && !done ? def.thresholds[reachedIdx] : 0;
  const progress = done ? 1 : Math.max(0, Math.min(1, (value - floor) / Math.max(1, target - floor)));
  const describe = (n: number) => tr(`trophies.items.${def.key}.desc`, { count: n, value: n.toLocaleString(i18n.language) });
  const reachedThreshold = reachedIdx >= 0 ? def.thresholds[reachedIdx] : def.thresholds[0];
  return {
    id: trophyId(def.key),
    key: def.key,
    category: def.category,
    theme: def.theme,
    title: tr(`trophies.items.${def.key}.title`),
    tier,
    nextTier: done ? null : tiers[nextIdx],
    value,
    target,
    progress,
    desc: describe(reachedThreshold),
    goalDesc: describe(target),
    hint: tr(`trophies.items.${def.key}.hint`),
    steps: def.thresholds.map((threshold, i) => ({ tier: tiers[i], threshold, reached: value >= threshold })),
  };
}

export function computeTrophies(stats: Partial<UserStats>, allUnlocked = false): Trophy[] {
  return TROPHY_DEFS.map((d) => evaluateTrophy(d, stats, allUnlocked));
}

/** Nombre de paliers atteints / total (pour les compteurs). */
export function tierCount(list: Trophy[]): { reached: number; total: number } {
  let reached = 0;
  let total = 0;
  for (const t of list) {
    total += t.steps.length;
    reached += t.steps.filter((s) => s.reached).length;
  }
  return { reached, total };
}

/** Les trophees les plus proches de leur prochain palier (deja entames en priorite). */
export function nearestTrophies(list: Trophy[], n = 3): Trophy[] {
  return list
    .filter((t) => t.nextTier !== null)
    .sort((a, b) => (b.progress - a.progress) || (a.target - b.target))
    .slice(0, n);
}

/** Libelle localise d'un palier. */
export function tierLabel(tier: TrophyTier): string {
  return tr(`trophies.tiers.${tier}`);
}

/**
 * Titre localise d'un trophee de vitrine. Les anciennes vitrines stockaient
 * l'identifiant d'un succes de l'ancien systeme : on retombe alors sur le
 * titre enregistre.
 */
export function trophyTitleById(id: string, fallback: string): string {
  if (!id.startsWith('t_')) return fallback;
  const key = id.slice(2);
  if (!TROPHY_DEFS.some((d) => d.key === key)) return fallback;
  return tr(`trophies.items.${key}.title`);
}

/** Detecte les paliers nouvellement atteints entre deux etats de stats. */
export function newlyReachedTiers(before: Partial<UserStats>, after: Partial<UserStats>): Trophy[] {
  const prev = new Map(computeTrophies(before).map((t) => [t.id, t.tier]));
  return computeTrophies(after).filter((t) => {
    if (!t.tier) return false;
    const old = prev.get(t.id) ?? null;
    return old === null || TIER_ORDER.indexOf(t.tier) > TIER_ORDER.indexOf(old);
  });
}

// ── ANNONCES « UNE SEULE FOIS » ─────────────────────────────────────────────
// Registre (par compte) du plus haut palier deja annonce ou deja vu pour
// chaque trophee. Un palier n'est celebre QUE s'il depasse ce registre : plus
// de « deblocage » repete quand les statistiques locales fluctuent ou quand la
// page avait deja montre le trophee (stats serveur, compte administrateur).
const announcedKey = (userId: string) => `plume_trophy_tiers_v1_${userId}`;

// Copie memoire : le registre reste coherent pendant la session meme si le
// stockage local est indisponible (navigation privee, tests).
const announcedMemory = new Map<string, Record<string, number>>();

function readAnnounced(userId: string): Record<string, number> | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(announcedKey(userId)) : null;
    if (raw) return JSON.parse(raw) as Record<string, number>;
  } catch { /* stockage indisponible : repli memoire */ }
  return announcedMemory.get(userId) ?? null;
}

function writeAnnounced(userId: string, map: Record<string, number>): void {
  announcedMemory.set(userId, map);
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(announcedKey(userId), JSON.stringify(map)); } catch { /* stockage indisponible */ }
}

const tierIndex = (t: Trophy) => (t.tier ? t.steps.findIndex((s) => s.tier === t.tier) : -1);

/** Memorise les paliers affiches (sans annonce). */
export function markTrophiesSeen(userId: string, trophies: Trophy[]): void {
  const map = { ...(readAnnounced(userId) || {}) };
  let dirty = false;
  for (const t of trophies) {
    const idx = tierIndex(t);
    if (idx > (map[t.id] ?? -1)) { map[t.id] = idx; dirty = true; }
  }
  if (dirty || !readAnnounced(userId)) writeAnnounced(userId, map);
}

/**
 * Paliers a annoncer (jamais deux fois). Premier passage sur l'appareil :
 * le registre est initialise en silence (pas d'avalanche d'annonces).
 */
export function takeTiersToAnnounce(userId: string, trophies: Trophy[]): Trophy[] {
  const existing = readAnnounced(userId);
  if (!existing) { markTrophiesSeen(userId, trophies); return []; }
  const fresh = trophies.filter((t) => tierIndex(t) > (existing[t.id] ?? -1));
  if (fresh.length) markTrophiesSeen(userId, trophies);
  return fresh;
}

/**
 * Detail d'un trophee de vitrine vu par un visiteur : titre, palier et
 * description du palier atteint, d'apres l'identifiant et le palier stockes
 * (ou retrouve depuis le titre « Titre · Palier » des anciennes vitrines).
 */
export function describeShowcaseTrophy(id: string, title: string, storedTier?: string | null): { title: string; tier: TrophyTier | null; desc: string } | null {
  if (!id.startsWith('t_')) return null;
  const def = TROPHY_DEFS.find((d) => d.key === id.slice(2));
  if (!def) return null;
  const tiers = tiersFor(def.thresholds.length);
  let tier: TrophyTier | null = tiers.includes(storedTier as TrophyTier) ? (storedTier as TrophyTier) : null;
  if (!tier) tier = tiers.find((t) => title.endsWith(` · ${tierLabel(t)}`)) ?? null;
  const n = def.thresholds[tier ? tiers.indexOf(tier) : 0];
  return {
    title: tr(`trophies.items.${def.key}.title`),
    tier,
    desc: tr(`trophies.items.${def.key}.desc`, { count: n, value: n.toLocaleString(i18n.language) }),
  };
}

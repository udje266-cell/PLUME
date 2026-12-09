/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * BANNIERES DE COMMENTAIRE animees, debloquees par les trophees. Partage
 * client/serveur (le serveur valide l'identifiant choisi).
 *
 * Animations : Noto Animated Emoji (Google), licence CC BY 4.0, fichiers
 * Lottie telecharges dans public/banners/<code>.json.
 */

import type { TrophyTier } from './trophies';

export interface CommentBannerDef {
  id: string;
  /** Fichier d'animation (public/banners/<lottie>.json). */
  lottie: string;
  /** Trophee requis et palier minimum ; 'anyGold' = un trophee en or ; 'legend' = une legende. */
  unlock: { trophy: string; tier: TrophyTier } | 'anyGold' | 'legend';
  /** Degrade de fond (clair, sombre). */
  gradient: string;
}

export const COMMENT_BANNERS: CommentBannerDef[] = [
  { id: 'library', lottie: '1f4da', unlock: { trophy: 'firstPage', tier: 'gold' }, gradient: 'from-[#F5F2FD] to-[#EBE4FB] dark:from-[#1E1814] dark:to-[#2A1F3D]' },
  { id: 'stardust', lottie: '2728', unlock: { trophy: 'starSower', tier: 'bronze' }, gradient: 'from-[#FFF8E1] to-[#F5F2FD] dark:from-[#2A2410] dark:to-[#1E1814]' },
  { id: 'vividInk', lottie: '1f4ac', unlock: { trophy: 'critic', tier: 'bronze' }, gradient: 'from-[#EAF4FF] to-[#F5F2FD] dark:from-[#14202E] dark:to-[#1E1814]' },
  { id: 'writersHand', lottie: '270d_fe0f', unlock: { trophy: 'published', tier: 'bronze' }, gradient: 'from-[#FDF1E7] to-[#F5F2FD] dark:from-[#2A1B12] dark:to-[#1E1814]' },
  { id: 'shootingStar', lottie: '1f4ab', unlock: { trophy: 'pageEater', tier: 'bronze' }, gradient: 'from-[#FFF5D6] to-[#EBE4FB] dark:from-[#2A2410] dark:to-[#1E1814]' },
  { id: 'midnight', lottie: '1f31b', unlock: { trophy: 'midnight', tier: 'silver' }, gradient: 'from-[#E4E8F7] to-[#D7C9F7] dark:from-[#101428] dark:to-[#1E1830]' },
  { id: 'dawn', lottie: '1f305', unlock: { trophy: 'dawn', tier: 'silver' }, gradient: 'from-[#FFE6D9] to-[#FFF5E0] dark:from-[#2E1A14] dark:to-[#2A2410]' },
  { id: 'hearts', lottie: '1f495', unlock: { trophy: 'heartsWon', tier: 'silver' }, gradient: 'from-[#FDE8F1] to-[#F5F2FD] dark:from-[#2E1420] dark:to-[#1E1814]' },
  { id: 'flame', lottie: '1f525', unlock: { trophy: 'ritual', tier: 'silver' }, gradient: 'from-[#FFEBDD] to-[#FFF7E8] dark:from-[#2E1A10] dark:to-[#1E1814]' },
  { id: 'galaxy', lottie: '1f30c', unlock: { trophy: 'genreExplorer', tier: 'silver' }, gradient: 'from-[#E6E3FA] to-[#D7E4F7] dark:from-[#16123A] dark:to-[#0F1A2E]' },
  { id: 'goldMedal', lottie: '1f947', unlock: 'anyGold', gradient: 'from-[#FFF3CC] to-[#FFE9A8] dark:from-[#2E2410] dark:to-[#3A2C0E]' },
  { id: 'crown', lottie: '1f451', unlock: 'legend', gradient: 'from-[#FFF3CC] via-[#F5F2FD] to-[#EBE4FB] dark:from-[#3A2C0E] dark:via-[#1E1814] dark:to-[#2A1F3D]' },
];

export const COMMENT_BANNER_IDS = COMMENT_BANNERS.map((b) => b.id);

export function commentBannerById(id: string | null | undefined): CommentBannerDef | null {
  return (id && COMMENT_BANNERS.find((b) => b.id === id)) || null;
}

const TIER_RANK: Record<TrophyTier, number> = { bronze: 0, silver: 1, gold: 2 };

/** Banniere debloquee d'apres les trophees (palier atteint) et les legendes. */
export function isBannerUnlocked(
  def: CommentBannerDef,
  trophies: Array<{ key: string; tier: TrophyTier | null }>,
  hasLegend: boolean,
): boolean {
  if (def.unlock === 'legend') return hasLegend;
  if (def.unlock === 'anyGold') return trophies.some((t) => t.tier === 'gold');
  const need = def.unlock;
  const t = trophies.find((x) => x.key === need.trophy);
  return !!t?.tier && TIER_RANK[t.tier] >= TIER_RANK[need.tier];
}

// Bannieres deja connues (annoncees) par compte : annonce UNE seule fois.
const seenKey = (userId: string) => `plume_banners_seen_v1_${userId}`;
const seenMemory = new Map<string, string[]>();

function readSeen(userId: string): string[] | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(seenKey(userId)) : null;
    if (raw) return JSON.parse(raw) as string[];
  } catch { /* repli memoire */ }
  return seenMemory.get(userId) ?? null;
}

function writeSeen(userId: string, ids: string[]): void {
  seenMemory.set(userId, ids);
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(seenKey(userId), JSON.stringify(ids)); } catch { /* indisponible */ }
}

/** Bannieres nouvellement debloquees (premier passage : initialisation silencieuse). */
export function takeNewBanners(
  userId: string,
  trophies: Array<{ key: string; tier: TrophyTier | null }>,
  hasLegend: boolean,
): CommentBannerDef[] {
  const unlocked = COMMENT_BANNERS.filter((b) => isBannerUnlocked(b, trophies, hasLegend));
  const seen = readSeen(userId);
  if (!seen) { writeSeen(userId, unlocked.map((b) => b.id)); return []; }
  const fresh = unlocked.filter((b) => !seen.includes(b.id));
  if (fresh.length) writeSeen(userId, [...seen, ...fresh.map((b) => b.id)]);
  return fresh;
}

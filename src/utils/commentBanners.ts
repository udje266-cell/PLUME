/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * BANNIERES DE COMMENTAIRE animees, debloquees par les trophees. Partage
 * client/serveur (le serveur valide l'identifiant choisi).
 *
 * Visuels : scenes dessinees et animees en SVG (utils/bannerScenes.ts).
 */

import type { TrophyTier } from './trophies';
import type { SceneSprite } from '../components/shop/SceneSprites';

export interface CommentBannerDef {
  id: string;
  /** Trophee requis et palier minimum ; 'anyGold' = un trophee en or ; 'legend' = une legende. */
  unlock: { trophy: string; tier: TrophyTier } | 'anyGold' | 'legend' | 'shop';
}

export const COMMENT_BANNERS: CommentBannerDef[] = [
  { id: 'library', unlock: { trophy: 'firstPage', tier: 'gold' } },
  { id: 'stardust', unlock: { trophy: 'starSower', tier: 'bronze' } },
  { id: 'vividInk', unlock: { trophy: 'critic', tier: 'bronze' } },
  { id: 'writersHand', unlock: { trophy: 'published', tier: 'bronze' } },
  { id: 'shootingStar', unlock: { trophy: 'pageEater', tier: 'bronze' } },
  { id: 'midnight', unlock: { trophy: 'midnight', tier: 'silver' } },
  { id: 'dawn', unlock: { trophy: 'dawn', tier: 'silver' } },
  { id: 'hearts', unlock: { trophy: 'heartsWon', tier: 'silver' } },
  { id: 'flame', unlock: { trophy: 'ritual', tier: 'silver' } },
  { id: 'galaxy', unlock: { trophy: 'genreExplorer', tier: 'silver' } },
  { id: 'goldMedal', unlock: 'anyGold' },
  { id: 'crown', unlock: 'legend' },
  // Bannieres de la boutique (achetees avec des Plumes).
  { id: 'banner_forest', unlock: 'shop' },
  { id: 'banner_ocean', unlock: 'shop' },
  { id: 'banner_golden_library', unlock: 'shop' },
  { id: 'banner_owl', unlock: 'shop' },
  { id: 'banner_ink', unlock: 'shop' },
  { id: 'banner_moon', unlock: 'shop' },
  { id: 'banner_pages', unlock: 'shop' },
  { id: 'banner_candle', unlock: 'shop' },
  { id: 'banner_herb', unlock: 'shop' },
  { id: 'banner_merchant', unlock: 'shop' },
  { id: 'banner_grimoire', unlock: 'shop' },
  { id: 'banner_phoenix', unlock: 'shop' },
  { id: 'banner_celestial', unlock: 'shop' },
  { id: 'banner_rosace', unlock: 'shop' },
  { id: 'banner_crown', unlock: 'shop' },
  { id: 'banner_fenrir', unlock: 'shop' },
  { id: 'banner_mamiwata', unlock: 'shop' },
  { id: 'banner_anansi', unlock: 'shop' },
  { id: 'banner_baleine', unlock: 'shop' },
  { id: 'banner_chouette', unlock: 'shop' },
  { id: 'banner_dawn', unlock: 'shop' },
  { id: 'banner_griot', unlock: 'shop' },
  { id: 'banner_machine', unlock: 'shop' },
  { id: 'banner_courrier', unlock: 'shop' },
  { id: 'banner_kitsune', unlock: 'shop' },
  { id: 'banner_griffon', unlock: 'shop' },
  { id: 'banner_library', unlock: 'shop' },
  { id: 'banner_dragon', unlock: 'shop' },
  { id: 'banner_cat', unlock: 'shop' },
  { id: 'banner_fox', unlock: 'shop' },
  { id: 'banner_abysses', unlock: 'shop' },
  { id: 'banner_automne', unlock: 'shop' },
  { id: 'banner_givre', unlock: 'shop' },
  { id: 'banner_rouages', unlock: 'shop' },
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
  ownedItems: string[] = [],
): boolean {
  if (def.unlock === 'shop') return ownedItems.includes(def.id);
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

/** Bannieres ILLUSTREES (image 4:1 en en-tete du commentaire, public/cosmetics/banners). */
/** Bannieres sur papier clair : trait qui s'ecrit en tete, texte a l'encre. */
/** Bannieres de nuit : ciel plein cadre, etoiles qui scintillent, etoile filante. */
export const NIGHT_BANNERS = new Set(['banner_merchant', 'banner_moon', 'banner_candle', 'banner_grimoire', 'banner_phoenix', 'banner_celestial', 'banner_rosace', 'banner_crown', 'banner_rouages', 'banner_givre', 'banner_automne', 'banner_abysses', 'banner_kitsune', 'banner_griffon', 'banner_fenrir', 'banner_mamiwata', 'banner_anansi', 'banner_baleine', 'banner_chouette', 'banner_griot', 'banner_machine', 'banner_courrier', 'banner_dawn']);
/** Couleur du bas de l'image (prolonge le decor sous le texte). */
export const NIGHT_BANNER_BOTTOM: Record<string, string> = {
  banner_merchant: '#10011C', banner_moon: '#5800D2', banner_candle: '#2F0F04',
  banner_grimoire: '#150117', banner_phoenix: '#420259', banner_celestial: '#040225', banner_rosace: '#24222F', banner_crown: '#F7E0BD', banner_fenrir: '#0B152F', banner_mamiwata: '#002D30', banner_anansi: '#1F0825', banner_baleine: '#121133', banner_chouette: '#10192B', banner_griot: '#251106', banner_machine: '#091E20', banner_courrier: '#290911', banner_dawn: '#151233', banner_kitsune: '#13163C', banner_griffon: '#16234E', banner_abysses: '#002026', banner_automne: '#44070F', banner_givre: '#021940', banner_rouages: '#2E150C',
};
/** Bannieres plein cadre CLAIRES : texte a l'encre sombre. */
/** Fond propre (sans le personnage, qui est anime a part). */
export const NIGHT_BANNER_SKY: Record<string, string> = { banner_phoenix: '/cosmetics/banners/banner_phoenix_sky.webp' };
export const LIGHT_FULL_BANNERS = new Set(['banner_crown']);
/**
 * Effets poses sur les bannieres de la Collection d'or (positions en % de
 * l'image 3:1) : etincelles, halos, braises, rayons, reflet qui balaie.
 */
export interface RichBannerPart { poly: string; origin: string; anim: 'sway' | 'flap' | 'bob' | 'drift' | 'hue' }
export interface RichBannerFx { sparks?: Array<[number, number]>; glows?: Array<[number, number, number]>; embers?: boolean; rays?: number[]; sweep?: boolean; letters?: [number, number]; dust?: boolean; bird?: boolean; shoot?: boolean; parts?: RichBannerPart[]; sprites?: SceneSprite[] }
export const RICH_BANNER_FX: Record<string, RichBannerFx> = {
  // Animations completes : le decor anime suffit, aucun effet ajoute.
  banner_fenrir: {},
  banner_mamiwata: {},
  banner_anansi: {},
  banner_baleine: {},
  banner_chouette: {},
  banner_griot: {},
  banner_machine: {},
  banner_courrier: {},
  banner_dawn: {},
  // Rouages : le grand engrenage tourne, la trotteuse avance, la flamme de la
  // lanterne vacille dans son halo, le lierre se balance.
  banner_rouages: { glows: [[17.3, 22.4, 9]], sparks: [[17.3, 19]], sprites: [
    { src: 'banner_rouages/gear', box: [46.593, -5.525, 11.786, 35.221], anim: 'spin', pivot: [50.23, 50.0], mask: true, dur: 30 },
    { src: 'banner_rouages/hand', box: [63.812, -4.696, 24.125, 72.376], anim: 'seconds', pivot: [50.0, 50.0], dur: 60 },
    { src: 'banner_rouages/hub', box: [74.724, 28.039, 2.302, 6.906], anim: 'none' },
    { src: 'banner_rouages/flame', box: [15.193, 13.812, 4.144, 17.265], anim: 'twinkle', dur: 1.7, amp: 1.25 },
    { src: 'banner_rouages/ivyL', box: [1.934, 17.956, 9.945, 35.635], anim: 'swing', pivot: [45.37, 7.75], mask: true, dur: 5, delay: 0, amp: 1.6 },
    { src: 'banner_rouages/ivyR', box: [20.626, 23.204, 10.313, 28.177], anim: 'swing', pivot: [66.96, 9.8], mask: true, dur: 5.6, delay: -2, amp: 2.2 },
  ] },
  // Givre : la neige tombe doucement, les glacons brillent, les branches de
  // sapin bougent et laissent tomber leur neige.
  banner_givre: { sparks: [[64, 21], [71.5, 24], [21, 14]], sprites: [
    { src: 'banner_givre/brL', box: [0.0, 0.0, 28.729, 50.967], anim: 'swing', pivot: [48.08, 0.0], mask: true, dur: 6, delay: 0, amp: 1.3 },
    { src: 'banner_givre/brM', box: [26.519, 0.0, 25.691, 37.845], anim: 'swing', pivot: [50.9, 0.0], mask: true, dur: 5.2, delay: -1.5, amp: 1.6 },
    { src: 'banner_givre/brR1', box: [50.0, 0.0, 30.295, 36.464], anim: 'swing', pivot: [50.76, 0.0], mask: true, dur: 5.8, delay: -3, amp: 1.4 },
    { src: 'banner_givre/brR2', box: [78.085, 0.0, 21.915, 53.039], anim: 'swing', pivot: [55.46, 0.0], mask: true, dur: 6.4, delay: -0.8, amp: 1.2 },
    { src: 'banner_givre/ice', box: [0.0, 0.0, 100.0, 52.486], anim: 'sweep', mask: true, dur: 6, shine: 'ice' },
    { src: 'banner_givre/snow0', box: [3.361, 32.597, 2.026, 6.077], anim: 'fall', dur: 7.7, delay: -6.2, amp: 950 },
    { src: 'banner_givre/snow1', box: [6.722, 17.68, 2.026, 6.077], anim: 'fall', dur: 7.6, delay: -0.0, amp: 790 },
    { src: 'banner_givre/snow2', box: [13.674, 37.845, 2.026, 6.077], anim: 'fall', dur: 7.4, delay: -3.7, amp: 944 },
    { src: 'banner_givre/snow3', box: [18.969, 25.138, 2.026, 6.077], anim: 'fall', dur: 5.8, delay: -3.6, amp: 783 },
    { src: 'banner_givre/snow4', box: [25.599, 29.42, 2.026, 6.077], anim: 'fall', dur: 6.7, delay: -8.0, amp: 942 },
    { src: 'banner_givre/snow5', box: [32.735, 34.669, 2.026, 6.077], anim: 'fall', dur: 8.0, delay: -1.7, amp: 886 },
    { src: 'banner_givre/snow6', box: [38.904, 20.442, 2.026, 6.077], anim: 'fall', dur: 6.8, delay: -0.4, amp: 833 },
    { src: 'banner_givre/snow7', box: [41.897, 19.89, 2.026, 6.077], anim: 'fall', dur: 6.4, delay: -7.3, amp: 854 },
    { src: 'banner_givre/snow8', box: [50.783, 32.735, 2.026, 6.077], anim: 'fall', dur: 6.5, delay: -4.0, amp: 813 },
    { src: 'banner_givre/snow9', box: [54.65, 42.265, 2.026, 6.077], anim: 'fall', dur: 5.6, delay: -5.5, amp: 703 },
    { src: 'banner_givre/snow10', box: [62.983, 21.547, 2.026, 6.077], anim: 'fall', dur: 6.1, delay: -0.0, amp: 885 },
    { src: 'banner_givre/snow11', box: [68.785, 33.702, 2.026, 6.077], anim: 'fall', dur: 5.8, delay: -7.0, amp: 746 },
    { src: 'banner_givre/snow12', box: [72.376, 29.558, 2.026, 6.077], anim: 'fall', dur: 7.5, delay: -5.1, amp: 712 },
    { src: 'banner_givre/snow13', box: [80.433, 28.591, 2.026, 6.077], anim: 'fall', dur: 6.6, delay: -4.1, amp: 727 },
    { src: 'banner_givre/snow14', box: [85.958, 39.088, 2.026, 6.077], anim: 'fall', dur: 6.1, delay: -4.8, amp: 732 },
    { src: 'banner_givre/snow15', box: [89.871, 33.564, 2.026, 6.077], anim: 'fall', dur: 6.0, delay: -1.2, amp: 816 },
    { src: 'banner_givre/drop0', box: [6.676, 24.171, 2.762, 8.287], anim: 'fall', dur: 3.6, delay: 0.0, amp: 700 },
    { src: 'banner_givre/drop1', box: [24.401, 16.575, 2.762, 8.287], anim: 'fall', dur: 3.6, delay: -1.7, amp: 700 },
    { src: 'banner_givre/drop2', box: [62.845, 12.431, 2.762, 8.287], anim: 'fall', dur: 3.6, delay: -3.4, amp: 700 },
    { src: 'banner_givre/drop3', box: [91.16, 30.387, 2.762, 8.287], anim: 'fall', dur: 3.6, delay: -5.1, amp: 700 },
  ] },
  // Automne : la branche se balance, des feuilles tombent en tournoyant,
  // la lumiere chaude respire derriere le feuillage.
  banner_automne: { glows: [[3, 14, 16], [30, 10, 14], [47, 7, 16], [80, 4, 14]], sprites: [
    { src: 'banner_automne/branch', box: [29.926, 0.0, 71.455, 64.088], anim: 'swing', pivot: [68.21, 21.84], mask: true, dur: 6.5, delay: 0, amp: 0.8 },
    { src: 'banner_automne/left', box: [-1.381, 0.0, 22.053, 30.11], anim: 'swing', pivot: [45.56, 0.0], mask: true, dur: 5, delay: -2, amp: 1.8 },
    { src: 'banner_automne/leaf0', box: [28.821, 34.807, 3.913, 10.359], anim: 'fall', dur: 7.0, delay: -0.8, amp: 388 },
    { src: 'banner_automne/leaf1', box: [37.845, 36.878, 4.144, 9.807], anim: 'fall', dur: 7.3, delay: -0.9, amp: 285 },
    { src: 'banner_automne/leaf2', box: [45.626, 38.95, 4.742, 12.431], anim: 'fall', dur: 7.0, delay: -5.9, amp: 328 },
    { src: 'banner_automne/leaf3', box: [51.842, 36.74, 5.341, 12.569], anim: 'fall', dur: 7.2, delay: -2.3, amp: 363 },
    { src: 'banner_automne/leaf4', box: [64.273, 51.934, 3.683, 9.669], anim: 'fall', dur: 6.3, delay: -7.1, amp: 307 },
    { src: 'banner_automne/leaf5', box: [68.969, 34.807, 4.466, 10.635], anim: 'fall', dur: 5.6, delay: -5.7, amp: 383 },
    { src: 'banner_automne/leaf6', box: [74.54, 43.094, 4.696, 12.431], anim: 'fall', dur: 7.8, delay: -1.7, amp: 365 },
    { src: 'banner_automne/leaf7', box: [83.61, 41.16, 4.558, 10.912], anim: 'fall', dur: 7.3, delay: -1.7, amp: 378 },
  ] },
  // Abysses : la surface ondule, les rayons respirent, un banc de poissons
  // traverse, des bulles montent, les algues se balancent.
  banner_kitsune: { shoot: true, sparks: [[6, 9], [22, 6], [31, 17], [44, 8], [15, 30], [52, 26]], sprites: [
    { src: 'banner_kitsune/moon', box: [54.558, 0.0, 29.006, 83.564], anim: 'glow', dur: 5.5, delay: 0 },
    { src: 'banner_kitsune/tails', box: [75.967, 0.0, 24.033, 77.348], anim: 'swing', pivot: [13.41, 80.36], dur: 4.2, delay: 0, amp: 2.2 },
    { src: 'banner_kitsune/fire0', box: [2.348, 44.061, 7.551, 22.652], anim: 'bob', dur: 3.2, delay: -0.0, amp: 12 },
    { src: 'banner_kitsune/fire1', box: [48.389, 35.912, 7.919, 23.757], anim: 'bob', dur: 3.6, delay: -1.2, amp: -14 },
    { src: 'banner_kitsune/fire2', box: [29.328, 53.039, 9.761, 29.282], anim: 'bob', dur: 4.0, delay: -2.1, amp: 12 },
    { src: 'banner_kitsune/fire3', box: [39.917, 54.834, 6.814, 20.442], anim: 'bob', dur: 3.2, delay: -3.0, amp: -14 },
    { src: 'banner_kitsune/fire4', box: [12.247, 66.851, 5.893, 17.68], anim: 'bob', dur: 3.6, delay: -0.6, amp: 12 },
    { src: 'banner_kitsune/star0', box: [1.381, 42.127, 1.105, 3.315], anim: 'twinkle', dur: 2.4, delay: 0.0, amp: 60 },
    { src: 'banner_kitsune/star1', box: [48.389, 43.094, 1.105, 3.315], anim: 'twinkle', dur: 2.9, delay: -0.7, amp: 60 },
    { src: 'banner_kitsune/star2', box: [10.083, 2.348, 1.105, 3.315], anim: 'twinkle', dur: 3.4, delay: -1.4, amp: 60 },
    { src: 'banner_kitsune/star3', box: [54.052, 39.365, 1.105, 3.315], anim: 'twinkle', dur: 3.9, delay: -2.1, amp: 60 },
    { src: 'banner_kitsune/star4', box: [11.556, 19.751, 1.105, 3.315], anim: 'twinkle', dur: 2.4, delay: -2.8, amp: 60 },
    { src: 'banner_kitsune/star5', box: [36.971, 20.304, 1.105, 3.315], anim: 'twinkle', dur: 2.9, delay: -3.5, amp: 60 },
    { src: 'banner_kitsune/star6', box: [48.02, 43.508, 1.105, 3.315], anim: 'twinkle', dur: 3.4, delay: -4.2, amp: 60 },
    { src: 'banner_kitsune/star7', box: [38.214, 18.232, 1.105, 3.315], anim: 'twinkle', dur: 3.9, delay: -4.9, amp: 60 },
    { src: 'banner_kitsune/star8', box: [55.11, -1.105, 1.105, 3.315], anim: 'twinkle', dur: 2.4, delay: -5.6, amp: 60 },
    { src: 'banner_kitsune/petal0', box: [90.562, 16.575, 1.197, 2.762], anim: 'fall', dur: 6, delay: 0, amp: 1400 },
    { src: 'banner_kitsune/petal1', box: [95.028, 8.287, 1.473, 3.453], anim: 'fall', dur: 7, delay: -1.6, amp: 1600 },
    { src: 'banner_kitsune/petal2', box: [84.761, 5.525, 1.75, 4.144], anim: 'fall', dur: 8, delay: -3.1, amp: 1800 },
    { src: 'banner_kitsune/petal3', box: [97.928, 24.862, 1.197, 2.762], anim: 'fall', dur: 6, delay: -0.8, amp: 1400 },
    { src: 'banner_kitsune/petal4', box: [77.532, 4.144, 1.473, 3.453], anim: 'fall', dur: 7, delay: -2.4, amp: 1600 },
    { src: 'banner_kitsune/petal5', box: [92.587, 27.624, 1.75, 4.144], anim: 'fall', dur: 8, delay: -4.0, amp: 1800 },
    { src: 'banner_kitsune/petal6', box: [73.987, 8.287, 1.197, 2.762], anim: 'fall', dur: 6, delay: -5.1, amp: 1400 },
  ] },
  banner_griffon: { sprites: [
    { src: 'banner_griffon/sun', box: [50.414, 24.171, 26.703, 75.829], anim: 'glow', dur: 5, delay: 0 },
    { src: 'banner_griffon/wingL', box: [34.53, 0.0, 38.904, 61.464], anim: 'flap', pivot: [93.49, 56.18], dur: 2.6, delay: 0, amp: 4.0 },
    { src: 'banner_griffon/wingR', box: [76.427, 0.0, 25.414, 55.939], anim: 'flap', pivot: [9.96, 58.02], dur: 2.6, delay: 0, amp: -4.0 },
    { src: 'banner_griffon/shine', box: [35.912, 0.0, 64.088, 55.249], anim: 'sweep', mask: true, dur: 5, shine: 'gold' },
    { src: 'banner_griffon/body', box: [66.298, 8.287, 15.654, 74.586], anim: 'none' },
  ] },
  banner_abysses: { sprites: [
    { src: 'banner_abysses/surface', box: [-1.98, 0.0, 103.959, 25.414], anim: 'drift', mask: true, dur: 6, delay: 0, amp: 0.7 },
    { src: 'banner_abysses/glint', box: [0.0, 0.0, 100.0, 23.895], anim: 'sweep', mask: true, dur: 4.5, shine: 'aqua' },
    { src: 'banner_abysses/raysL', box: [17.495, 5.939, 39.963, 58.425], anim: 'glow', dur: 4.6, delay: 0 },
    { src: 'banner_abysses/raysR', box: [50.0, 5.939, 37.477, 58.425], anim: 'glow', dur: 4.6, delay: -2.3 },
    { src: 'banner_abysses/kelpL', box: [-1.381, 1.796, 13.72, 36.74], anim: 'swing', pivot: [10.07, 89.02], mask: true, dur: 5.5, delay: 0, amp: 2.5 },
    { src: 'banner_abysses/kelpR', box: [73.112, 24.309, 17.265, 39.779], anim: 'swing', pivot: [74.65, 89.72], mask: true, dur: 5, delay: -2, amp: 2.5 },
    { src: 'banner_abysses/fish0', box: [9.899, 21.961, 6.215, 12.983], anim: 'swim', dur: 16, delay: 0.0, amp: 1500 },
    { src: 'banner_abysses/fish1', box: [14.365, 18.37, 4.282, 8.011], anim: 'swim', dur: 16, delay: -0.35, amp: 1875 },
    { src: 'banner_abysses/fish2', box: [7.689, 31.077, 4.65, 9.669], anim: 'swim', dur: 16, delay: -0.7, amp: 2000 },
    { src: 'banner_abysses/fish3', box: [16.575, 27.624, 4.834, 9.116], anim: 'swim', dur: 16, delay: -1.05, amp: 1666 },
    { src: 'banner_abysses/fish4', box: [5.433, 22.099, 4.052, 8.425], anim: 'swim', dur: 16, delay: -1.4, amp: 2307 },
    { src: 'banner_abysses/fish5', box: [13.076, 37.017, 3.775, 7.044], anim: 'swim', dur: 16, delay: -1.75, amp: 2142 },
    { src: 'banner_abysses/fish6', box: [19.613, 22.376, 3.729, 7.735], anim: 'swim', dur: 16, delay: -2.1, amp: 2500 },
    { src: 'banner_abysses/bub0', box: [23.112, 48.343, 0.783, 2.348], anim: 'fall', dur: 5.0, delay: 0, amp: -900 },
    { src: 'banner_abysses/bub1', box: [40.976, 52.348, 1.059, 3.177], anim: 'fall', dur: 5.8, delay: -1.5, amp: -1000 },
    { src: 'banner_abysses/bub2', box: [47.284, 42.818, 1.381, 4.144], anim: 'fall', dur: 6.6, delay: -3, amp: -800 },
    { src: 'banner_abysses/bub3', box: [60.129, 49.862, 0.783, 2.348], anim: 'fall', dur: 5.0, delay: -0.7, amp: -900 },
    { src: 'banner_abysses/bub4', box: [31.492, 43.37, 1.059, 3.177], anim: 'fall', dur: 5.8, delay: -2.2, amp: -700 },
    { src: 'banner_abysses/bub5', box: [62.293, 54.834, 1.381, 4.144], anim: 'fall', dur: 6.6, delay: -3.6, amp: -1100 },
    { src: 'banner_abysses/bub6', box: [5.617, 48.343, 0.783, 2.348], anim: 'fall', dur: 5.0, delay: -1.1, amp: -800 },
    { src: 'banner_abysses/bub7', box: [78.453, 52.348, 1.059, 3.177], anim: 'fall', dur: 5.8, delay: -2.8, amp: -900 },
  ] },
  // Cle du Marchand : lanterne qui se balance, cle qui flotte, la lumiere
  // de la porte entrouverte respire, poussiere doree sur le fil.
  banner_merchant: { glows: [[8, 26, 14], [89, 30, 26], [79, 21, 8]], sparks: [[15, 9], [27, 14], [64, 28], [72, 25], [77, 19], [83, 27]], dust: true, sweep: true, parts: [
    { poly: '0% 0%, 12% 0%, 12% 46%, 0% 46%', origin: '8% 0%', anim: 'sway' },
  ] },
  // Grimoire : le sceau se balance, le livre rayonne et laisse s'envoler ses lettres.
  banner_grimoire: { sparks: [[49, 22], [20, 13], [62, 16]], glows: [[86, 20, 22], [49, 22, 8]], letters: [86, 16], dust: true, parts: [
    { poly: '0% 0%, 17% 0%, 17% 56%, 0% 56%', origin: '9% 6%', anim: 'sway' },
    { poly: '73% 0%, 100% 0%, 100% 42%, 73% 42%', origin: '86% 30%', anim: 'bob' },
  ] },
  // Phenix : les ailes battent, la traine ondule, les braises s'envolent.
  banner_phoenix: { embers: true, dust: true, bird: true },
  // Bibliotheque celeste : les livres flottent, les etoiles scintillent, une etoile file.
  banner_celestial: { sparks: [[4, 7], [4, 27], [48, 13], [71, 24], [20, 10], [57, 8]], glows: [[88, 16, 20], [48, 13, 10]], shoot: true, parts: [
    { poly: '4% 0%, 19% 0%, 19% 26%, 4% 26%', origin: '11% 20%', anim: 'bob' },
    { poly: '25.5% 9%, 33.5% 9%, 33.5% 24%, 25.5% 24%', origin: '29% 20%', anim: 'bob' },
    { poly: '54.5% 7%, 61.5% 7%, 61.5% 21%, 54.5% 21%', origin: '58% 18%', anim: 'bob' },
  ] },
  // Rosace : les couleurs du vitrail changent, les rayons respirent, poussiere dans la lumiere.
  banner_rosace: { rays: [16, 32, 50, 68, 84], sparks: [[50, 18], [31, 17], [66, 17]], dust: true, parts: [
    { poly: '5% 0%, 95% 0%, 95% 38%, 5% 38%', origin: '50% 20%', anim: 'hue' },
  ] },
  // Couronne : la couronne se balance, reflet royal sur la guirlande.
  banner_crown: { sparks: [[52, 10], [48, 8], [55, 8], [46, 30]], sweep: true, parts: [
    { poly: '43.5% 0%, 56.5% 0%, 56.5% 19%, 43.5% 19%', origin: '50% 19%', anim: 'sway' },
  ] },
};
export const PAPER_BANNERS = new Set(['banner_ink', 'banner_pages', 'banner_herb']);
/** Reglages des bannieres papier : fond, proportions du bandeau, avion. */
export const PAPER_BANNER_STYLE: Record<string, { paper: string; ratio: number; plane?: boolean; petals?: boolean }> = {
  banner_ink: { paper: '#FCECD7 url(/cosmetics/banners/banner_ink_paper.webp) center / cover', ratio: 260 / 1200 },
  banner_pages: { paper: '#FEF8F1', ratio: 110 / 1200, plane: true },
  banner_herb: { paper: '#FDF6EB', ratio: 149 / 1200, petals: true },
};
export const IMAGE_BANNERS = new Set(['banner_owl', 'banner_library', 'banner_dragon', 'banner_cat', 'banner_fox']);

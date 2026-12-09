/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * CATALOGUE DE LA BOUTIQUE (partage client / serveur). Les Plumes se gagnent
 * uniquement en relevant des defis ; rien ne s'achete avec de l'argent.
 *
 * - `exclusive` : « Collection d'or », achetable seulement si le membre a
 *   reussi PLUS de la moitie des defis du mois en cours.
 * - `rotation` : article LIMITE, en vente seulement la semaine ou sa rotation
 *   est a l'affiche (voir featuredRotation).
 */

export type ShopCategory = 'frame' | 'effect' | 'banner' | 'nameplate' | 'nameColor' | 'readerTheme' | 'pack';

export interface ShopItem {
  id: string;
  category: ShopCategory;
  price: number;
  exclusive?: boolean;
  /** Numero de rotation hebdomadaire (article limite). */
  rotation?: number;
  /** Pack : articles inclus. */
  contents?: string[];
}

export const SHOP_ITEMS: ShopItem[] = [
  // Cadres de photo
  { id: 'frame_ivy', category: 'frame', price: 1200 },
  { id: 'frame_quill', category: 'frame', price: 1600 },
  { id: 'frame_neon', category: 'frame', price: 1400 },
  { id: 'frame_flowers', category: 'frame', price: 1300 },
  { id: 'frame_amethyst', category: 'frame', price: 4200, exclusive: true },
  { id: 'frame_fireflies', category: 'frame', price: 2400, rotation: 0 },
  { id: 'frame_snow', category: 'frame', price: 2400, rotation: 1 },
  { id: 'frame_ember', category: 'frame', price: 2400, rotation: 2 },
  // Effets de profil (sur la banniere)
  { id: 'effect_petals', category: 'effect', price: 2500 },
  { id: 'effect_stars', category: 'effect', price: 2800 },
  { id: 'effect_fireflies', category: 'effect', price: 3200, rotation: 0 },
  { id: 'effect_snow', category: 'effect', price: 3200, rotation: 1 },
  { id: 'effect_embers', category: 'effect', price: 3200, rotation: 2 },
  // Bannieres de commentaire
  { id: 'banner_forest', category: 'banner', price: 1800 },
  { id: 'banner_ocean', category: 'banner', price: 1800 },
  { id: 'banner_golden_library', category: 'banner', price: 3600, exclusive: true },
  // Couleurs de pseudo (l'or reste reserve aux legendes)
  { id: 'name_aurora', category: 'nameColor', price: 2000 },
  { id: 'name_amethyst', category: 'nameColor', price: 1800 },
  { id: 'name_ember', category: 'nameColor', price: 2000 },
  // Styles de nom (police + effet) : meme case que les couleurs de pseudo.
  { id: 'style_handwritten', category: 'nameColor', price: 2200 },
  { id: 'style_calligraphy', category: 'nameColor', price: 2400 },
  { id: 'style_typewriter', category: 'nameColor', price: 2000 },
  { id: 'style_gothic', category: 'nameColor', price: 2600 },
  { id: 'style_rounded', category: 'nameColor', price: 1800 },
  { id: 'style_medieval', category: 'nameColor', price: 3000, exclusive: true },
  { id: 'style_retro', category: 'nameColor', price: 2400 },
  { id: 'style_lagoon', category: 'nameColor', price: 2200 },
  // Plaques de nom (bandeau illustre derriere le pseudo dans les listes)
  { id: 'plate_library', category: 'nameplate', price: 2500 },
  { id: 'plate_rain', category: 'nameplate', price: 2000 },
  { id: 'plate_lavender', category: 'nameplate', price: 2200 },
  { id: 'plate_ink', category: 'nameplate', price: 2000 },
  { id: 'plate_stars', category: 'nameplate', price: 3500, exclusive: true },
  { id: 'plate_embers', category: 'nameplate', price: 2800 },
  // Themes de liseuse
  { id: 'theme_parchment', category: 'readerTheme', price: 1500 },
  { id: 'theme_starry', category: 'readerTheme', price: 1500 },
  { id: 'theme_washi', category: 'readerTheme', price: 3000, exclusive: true },
  // Packs (prix reduit)
  { id: 'pack_fireflies', category: 'pack', price: 5900, rotation: 0, contents: ['frame_fireflies', 'effect_fireflies'] },
  { id: 'pack_amethyst', category: 'pack', price: 4800, contents: ['frame_neon', 'name_amethyst'] },
];

export const SHOP_ITEM_BY_ID = new Map(SHOP_ITEMS.map((i) => [i.id, i]));

/** Categories equipables (une seule a la fois par categorie). */
export const EQUIP_SLOTS = ['frame', 'effect', 'banner', 'nameplate', 'nameColor', 'readerTheme'] as const;
export type EquipSlot = (typeof EQUIP_SLOTS)[number];
export type Equipped = Partial<Record<EquipSlot, string | null>>;

const ROTATIONS = 3;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
// Lundi 1er janvier 2024 (UTC) : origine des semaines de rotation.
const EPOCH_MONDAY = Date.UTC(2024, 0, 1);

/** Numero de semaine (lundi -> dimanche, UTC). */
export function weekIndex(now: number = Date.now()): number {
  return Math.floor((now - EPOCH_MONDAY) / WEEK_MS);
}

/** Rotation a l'affiche cette semaine. */
export function featuredRotation(now: number = Date.now()): number {
  return ((weekIndex(now) % ROTATIONS) + ROTATIONS) % ROTATIONS;
}

/** Fin de la semaine en cours (dimanche minuit UTC), pour le compte a rebours. */
export function weekEndsAt(now: number = Date.now()): number {
  return EPOCH_MONDAY + (weekIndex(now) + 1) * WEEK_MS;
}

/** L'article est-il en vente maintenant ? */
export function isOnSale(item: ShopItem, now: number = Date.now()): boolean {
  return item.rotation === undefined || item.rotation === featuredRotation(now);
}

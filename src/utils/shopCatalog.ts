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

// Catalogue vide : les articles seront refaits plus tard (les anciens sont
// dans l'historique git). Le reste (Plumes, defis, ecran) reste en place.
export const SHOP_ITEMS: ShopItem[] = [];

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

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

export type ShopCategory = 'frame' | 'banner' | 'nameColor' | 'readerTheme' | 'messageCard' | 'pack';

export interface ShopItem {
  id: string;
  category: ShopCategory;
  price: number;
  exclusive?: boolean;
  /** Numero de rotation hebdomadaire (article limite). */
  rotation?: number;
  /** Offert (jamais vendu) : pack du Marchand, donne a la decouverte de la boutique. */
  granted?: boolean;
  /** Pack : articles inclus. */
  contents?: string[];
  /** Retire de la vente : ceux qui l'ont le gardent et peuvent toujours l'equiper. */
  retired?: boolean;
}

// Catalogue vide : les articles seront refaits plus tard (les anciens sont
// dans l'historique git). Le reste (Plumes, defis, ecran) reste en place.
/** Pack offert a la premiere decouverte de la boutique. */
export const MERCHANT_PACK = ['frame_merchant', 'banner_merchant', 'name_merchant', 'theme_merchant', 'card_merchant'];

/** Pack Premiere aube : offert par l'administrateur aux testeurs beta, jamais en vente. */
export const DAWN_PACK = ['frame_dawn', 'banner_dawn', 'name_dawn', 'theme_dawn', 'card_dawn'];

export const SHOP_ITEMS: ShopItem[] = [
  // Pack du Marchand (offert, jamais en vente)
  { id: 'frame_merchant', category: 'frame', price: 0, granted: true },
  { id: 'banner_merchant', category: 'banner', price: 0, granted: true },
  { id: 'name_merchant', category: 'nameColor', price: 0, granted: true },
  { id: 'theme_merchant', category: 'readerTheme', price: 0, granted: true },
  { id: 'card_merchant', category: 'messageCard', price: 0, granted: true },
  // Pack Premiere aube (offert aux testeurs beta, jamais en vente)
  { id: 'frame_dawn', category: 'frame', price: 0, granted: true },
  { id: 'banner_dawn', category: 'banner', price: 0, granted: true },
  { id: 'name_dawn', category: 'nameColor', price: 0, granted: true },
  { id: 'theme_dawn', category: 'readerTheme', price: 0, granted: true },
  { id: 'card_dawn', category: 'messageCard', price: 0, granted: true },
  // Collection d'or : Fenrir
  { id: 'frame_fenrir', category: 'frame', price: 6750, exclusive: true },
  { id: 'banner_fenrir', category: 'banner', price: 4500, exclusive: true },
  { id: 'name_fenrir', category: 'nameColor', price: 3750, exclusive: true },
  { id: 'card_fenrir', category: 'messageCard', price: 4500, exclusive: true },
  { id: 'pack_fenrir', category: 'pack', price: 18700, exclusive: true, contents: ['frame_fenrir', 'banner_fenrir', 'name_fenrir', 'card_fenrir'] },
  // Collection d'or : Mami Wata
  { id: 'frame_mamiwata', category: 'frame', price: 6750, exclusive: true },
  { id: 'banner_mamiwata', category: 'banner', price: 4500, exclusive: true },
  { id: 'name_mamiwata', category: 'nameColor', price: 3750, exclusive: true },
  { id: 'card_mamiwata', category: 'messageCard', price: 4500, exclusive: true },
  { id: 'pack_mamiwata', category: 'pack', price: 18700, exclusive: true, contents: ['frame_mamiwata', 'banner_mamiwata', 'name_mamiwata', 'card_mamiwata'] },
  // Collection d'or : Ananse
  { id: 'frame_anansi', category: 'frame', price: 6750, exclusive: true },
  { id: 'banner_anansi', category: 'banner', price: 4500, exclusive: true },
  { id: 'name_anansi', category: 'nameColor', price: 3750, exclusive: true },
  { id: 'card_anansi', category: 'messageCard', price: 4500, exclusive: true },
  { id: 'pack_anansi', category: 'pack', price: 18700, exclusive: true, contents: ['frame_anansi', 'banner_anansi', 'name_anansi', 'card_anansi'] },
  // Collection d'or : Baleine celeste
  { id: 'frame_baleine', category: 'frame', price: 6750, exclusive: true },
  { id: 'banner_baleine', category: 'banner', price: 4500, exclusive: true },
  { id: 'name_baleine', category: 'nameColor', price: 3750, exclusive: true },
  { id: 'card_baleine', category: 'messageCard', price: 4500, exclusive: true },
  { id: 'pack_baleine', category: 'pack', price: 18700, exclusive: true, contents: ['frame_baleine', 'banner_baleine', 'name_baleine', 'card_baleine'] },
  // Collection d'or : Chouette bibliothecaire
  { id: 'frame_chouette', category: 'frame', price: 6750, exclusive: true },
  { id: 'banner_chouette', category: 'banner', price: 4500, exclusive: true },
  { id: 'name_chouette', category: 'nameColor', price: 3750, exclusive: true },
  { id: 'card_chouette', category: 'messageCard', price: 4500, exclusive: true },
  { id: 'pack_chouette', category: 'pack', price: 18700, exclusive: true, contents: ['frame_chouette', 'banner_chouette', 'name_chouette', 'card_chouette'] },
  // Collection d'or : Griot
  { id: 'frame_griot', category: 'frame', price: 6750, exclusive: true },
  { id: 'banner_griot', category: 'banner', price: 4500, exclusive: true },
  { id: 'name_griot', category: 'nameColor', price: 3750, exclusive: true },
  { id: 'card_griot', category: 'messageCard', price: 4500, exclusive: true },
  { id: 'pack_griot', category: 'pack', price: 18700, exclusive: true, contents: ['frame_griot', 'banner_griot', 'name_griot', 'card_griot'] },
  // Collection d'or : Machine a ecrire enchantee
  { id: 'frame_machine', category: 'frame', price: 6750, exclusive: true },
  { id: 'banner_machine', category: 'banner', price: 4500, exclusive: true },
  { id: 'name_machine', category: 'nameColor', price: 3750, exclusive: true },
  { id: 'card_machine', category: 'messageCard', price: 4500, exclusive: true },
  { id: 'pack_machine', category: 'pack', price: 18700, exclusive: true, contents: ['frame_machine', 'banner_machine', 'name_machine', 'card_machine'] },
  // Collection d'or : Correspondance
  { id: 'frame_courrier', category: 'frame', price: 6750, exclusive: true },
  { id: 'banner_courrier', category: 'banner', price: 4500, exclusive: true },
  { id: 'name_courrier', category: 'nameColor', price: 3750, exclusive: true },
  { id: 'card_courrier', category: 'messageCard', price: 4500, exclusive: true },
  { id: 'pack_courrier', category: 'pack', price: 18700, exclusive: true, contents: ['frame_courrier', 'banner_courrier', 'name_courrier', 'card_courrier'] },
  // Collection d'or : Kitsune
  { id: 'frame_kitsune', category: 'frame', price: 6750, exclusive: true },
  { id: 'banner_kitsune', category: 'banner', price: 4500, exclusive: true },
  { id: 'name_kitsune', category: 'nameColor', price: 3750, exclusive: true },
  { id: 'card_kitsune', category: 'messageCard', price: 4500, exclusive: true },
  { id: 'pack_kitsune', category: 'pack', price: 18700, exclusive: true, contents: ['frame_kitsune', 'banner_kitsune', 'name_kitsune', 'card_kitsune'] },
  // Collection d'or : Griffon
  { id: 'frame_griffon', category: 'frame', price: 6750, exclusive: true },
  { id: 'banner_griffon', category: 'banner', price: 4500, exclusive: true },
  { id: 'name_griffon', category: 'nameColor', price: 3750, exclusive: true },
  { id: 'card_griffon', category: 'messageCard', price: 4500, exclusive: true },
  { id: 'pack_griffon', category: 'pack', price: 18700, exclusive: true, contents: ['frame_griffon', 'banner_griffon', 'name_griffon', 'card_griffon'] },
  // Themes de liseuse
  { id: 'theme_parchment', category: 'readerTheme', price: 2500 },
  { id: 'theme_starry', category: 'readerTheme', price: 2500 },
  { id: 'theme_washi', category: 'readerTheme', price: 3750, exclusive: true, retired: true },
  // Chaque pack contient aussi sa carte de message : decor pose derriere le
  // nom du membre, tel que les AUTRES le voient (liste des discussions).
  // 1. Encre & Plume
  { id: 'frame_ink', category: 'frame', price: 4500 },
  { id: 'banner_ink', category: 'banner', price: 3000 },
  { id: 'name_ink', category: 'nameColor', price: 2500 },
  { id: 'card_ink', category: 'messageCard', price: 3000 },
  { id: 'pack_ink', category: 'pack', price: 12500, contents: ['frame_ink', 'banner_ink', 'name_ink', 'card_ink'] },
  // 2. Clair de Lune
  { id: 'frame_moon', category: 'frame', price: 4500 },
  { id: 'banner_moon', category: 'banner', price: 3000 },
  { id: 'name_moon', category: 'nameColor', price: 2500 },
  { id: 'card_moon', category: 'messageCard', price: 3000 },
  { id: 'pack_moon', category: 'pack', price: 12500, contents: ['frame_moon', 'banner_moon', 'name_moon', 'card_moon'] },
  // 3. Pages volantes
  { id: 'frame_pages', category: 'frame', price: 4500 },
  { id: 'banner_pages', category: 'banner', price: 3000 },
  { id: 'name_pages', category: 'nameColor', price: 2500 },
  { id: 'card_pages', category: 'messageCard', price: 3000 },
  { id: 'pack_pages', category: 'pack', price: 12500, contents: ['frame_pages', 'banner_pages', 'name_pages', 'card_pages'] },
  // 4. Bougie
  { id: 'frame_candle', category: 'frame', price: 4500 },
  { id: 'banner_candle', category: 'banner', price: 3000 },
  { id: 'name_candle', category: 'nameColor', price: 2500 },
  { id: 'card_candle', category: 'messageCard', price: 3000 },
  { id: 'pack_candle', category: 'pack', price: 12500, contents: ['frame_candle', 'banner_candle', 'name_candle', 'card_candle'] },
  // 5. Herbier
  { id: 'frame_herb', category: 'frame', price: 4500 },
  { id: 'banner_herb', category: 'banner', price: 3000 },
  { id: 'name_herb', category: 'nameColor', price: 2500 },
  { id: 'card_herb', category: 'messageCard', price: 3000 },
  { id: 'pack_herb', category: 'pack', price: 12500, contents: ['frame_herb', 'banner_herb', 'name_herb', 'card_herb'] },
  // Milieu de gamme : Rouages
  { id: 'frame_rouages', category: 'frame', price: 5500 },
  { id: 'banner_rouages', category: 'banner', price: 3750 },
  { id: 'name_rouages', category: 'nameColor', price: 3000 },
  { id: 'card_rouages', category: 'messageCard', price: 3750 },
  { id: 'pack_rouages', category: 'pack', price: 15400, contents: ['frame_rouages', 'banner_rouages', 'name_rouages', 'card_rouages'] },
  // Milieu de gamme : Givre
  { id: 'frame_givre', category: 'frame', price: 5500 },
  { id: 'banner_givre', category: 'banner', price: 3750 },
  { id: 'name_givre', category: 'nameColor', price: 3000 },
  { id: 'card_givre', category: 'messageCard', price: 3750 },
  { id: 'pack_givre', category: 'pack', price: 15400, contents: ['frame_givre', 'banner_givre', 'name_givre', 'card_givre'] },
  // Milieu de gamme : Automne
  { id: 'frame_automne', category: 'frame', price: 5500 },
  { id: 'banner_automne', category: 'banner', price: 3750 },
  { id: 'name_automne', category: 'nameColor', price: 3000 },
  { id: 'card_automne', category: 'messageCard', price: 3750 },
  { id: 'pack_automne', category: 'pack', price: 15400, contents: ['frame_automne', 'banner_automne', 'name_automne', 'card_automne'] },
  // Milieu de gamme : Abysses
  { id: 'frame_abysses', category: 'frame', price: 5500 },
  { id: 'banner_abysses', category: 'banner', price: 3750 },
  { id: 'name_abysses', category: 'nameColor', price: 3000 },
  { id: 'card_abysses', category: 'messageCard', price: 3750 },
  { id: 'pack_abysses', category: 'pack', price: 15400, contents: ['frame_abysses', 'banner_abysses', 'name_abysses', 'card_abysses'] },
  // Collection d'or : Grimoire royal
  { id: 'frame_grimoire', category: 'frame', price: 6750, exclusive: true, retired: true },
  { id: 'banner_grimoire', category: 'banner', price: 4500, exclusive: true, retired: true },
  { id: 'name_grimoire', category: 'nameColor', price: 3750, exclusive: true, retired: true },
  { id: 'card_grimoire', category: 'messageCard', price: 4500, exclusive: true, retired: true },
  { id: 'pack_grimoire', category: 'pack', price: 18700, exclusive: true, retired: true, contents: ['frame_grimoire', 'banner_grimoire', 'name_grimoire', 'card_grimoire'] },
  // Collection d'or : Phenix de Plume
  { id: 'frame_phoenix', category: 'frame', price: 6750, exclusive: true, retired: true },
  { id: 'banner_phoenix', category: 'banner', price: 4500, exclusive: true, retired: true },
  { id: 'name_phoenix', category: 'nameColor', price: 3750, exclusive: true, retired: true },
  { id: 'card_phoenix', category: 'messageCard', price: 4500, exclusive: true, retired: true },
  { id: 'pack_phoenix', category: 'pack', price: 18700, exclusive: true, retired: true, contents: ['frame_phoenix', 'banner_phoenix', 'name_phoenix', 'card_phoenix'] },
  // Collection d'or : Bibliotheque celeste
  { id: 'frame_celestial', category: 'frame', price: 6750, exclusive: true, retired: true },
  { id: 'banner_celestial', category: 'banner', price: 4500, exclusive: true, retired: true },
  { id: 'name_celestial', category: 'nameColor', price: 3750, exclusive: true, retired: true },
  { id: 'card_celestial', category: 'messageCard', price: 4500, exclusive: true, retired: true },
  { id: 'pack_celestial', category: 'pack', price: 18700, exclusive: true, retired: true, contents: ['frame_celestial', 'banner_celestial', 'name_celestial', 'card_celestial'] },
  // Collection d'or : Rosace de verre
  { id: 'frame_rosace', category: 'frame', price: 6750, exclusive: true, retired: true },
  { id: 'banner_rosace', category: 'banner', price: 4500, exclusive: true, retired: true },
  { id: 'name_rosace', category: 'nameColor', price: 3750, exclusive: true, retired: true },
  { id: 'card_rosace', category: 'messageCard', price: 4500, exclusive: true, retired: true },
  { id: 'pack_rosace', category: 'pack', price: 18700, exclusive: true, retired: true, contents: ['frame_rosace', 'banner_rosace', 'name_rosace', 'card_rosace'] },
  // Collection d'or : Couronne des Auteurs
  { id: 'frame_crown', category: 'frame', price: 6750, exclusive: true, retired: true },
  { id: 'banner_crown', category: 'banner', price: 4500, exclusive: true, retired: true },
  { id: 'name_crown', category: 'nameColor', price: 3750, exclusive: true, retired: true },
  { id: 'card_crown', category: 'messageCard', price: 4500, exclusive: true, retired: true },
  { id: 'pack_crown', category: 'pack', price: 18700, exclusive: true, retired: true, contents: ['frame_crown', 'banner_crown', 'name_crown', 'card_crown'] },
];

export const SHOP_ITEM_BY_ID = new Map(SHOP_ITEMS.map((i) => [i.id, i]));

/** Prix plein des elements d'un pack (somme de leurs prix a l'unite). */
export function packFullPrice(pack: ShopItem): number {
  return (pack.contents || []).reduce((n, c) => n + (SHOP_ITEM_BY_ID.get(c)?.price || 0), 0);
}

/**
 * Prix d'un pack pour un membre qui en possede deja une partie : on ne paie
 * que les elements manquants, avec la meme remise que le pack complet
 * (arrondi a la dizaine). 0 = il a deja tout le pack.
 */
export function packPriceFor(pack: ShopItem, owned: Iterable<string>): number {
  if (!pack.contents) return pack.price;
  const have = new Set(owned);
  if (have.has(pack.id)) return 0;
  const full = packFullPrice(pack);
  const missing = pack.contents.filter((c) => !have.has(c)).reduce((n, c) => n + (SHOP_ITEM_BY_ID.get(c)?.price || 0), 0);
  if (!missing || !full) return 0;
  if (missing === full) return pack.price;
  return Math.round((pack.price * missing) / full / 10) * 10;
}

/** Pack auquel appartient un element (le pack du Marchand compte aussi). */
export function packOfItem(itemId: string): ShopItem | null {
  return SHOP_ITEMS.find((p) => p.contents?.includes(itemId)) || null;
}

/** Categories equipables (une seule a la fois par categorie). */
export const EQUIP_SLOTS = ['frame', 'banner', 'nameColor', 'readerTheme', 'messageCard'] as const;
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
  if (item.granted || item.retired) return false;
  return item.rotation === undefined || item.rotation === featuredRotation(now);
}

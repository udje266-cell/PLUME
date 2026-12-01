/**
 * Affichage traduit de la taxonomie (genres, catégories, ambiances, formats,
 * statuts, langues d'œuvre). Les VALEURS stockées restent en français ; seules
 * les étiquettes affichées passent par le namespace « taxonomy ».
 * Valeur inconnue → renvoyée telle quelle (defaultValue).
 */
import i18n from './index';

export type TaxonomyKind = 'genre' | 'category' | 'ambiance' | 'format' | 'status' | 'language';

/** « Thriller & Policier » → « thrillerPolicier », « Épouvante » → « epouvante ». */
export function taxonomySlug(value: string): string {
  const words = value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return words.map((w, i) => (i === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1))).join('');
}

export function labelTaxonomy(kind: TaxonomyKind, value: string | null | undefined): string {
  if (!value) return '';
  const slug = taxonomySlug(value);
  if (!slug) return value;
  return i18n.t(`taxonomy:${kind}.${slug}`, { defaultValue: value });
}

export const labelGenre = (value: string | null | undefined): string => labelTaxonomy('genre', value);
export const labelCategory = (value: string | null | undefined): string => labelTaxonomy('category', value);
export const labelAmbiance = (value: string | null | undefined): string => labelTaxonomy('ambiance', value);
export const labelFormat = (value: string | null | undefined): string => labelTaxonomy('format', value);
export const labelStatus = (value: string | null | undefined): string => labelTaxonomy('status', value);
/** Langue d'œuvre : accepte un code ISO (« en ») ou un ancien libellé (« Anglais »). */
export const labelStoryLanguage = (value: string | null | undefined): string => labelTaxonomy('language', value);

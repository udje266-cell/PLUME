/**
 * Langue d'une œuvre et traduction automatique — logique PURE partagée
 * client/serveur (aucune dépendance au DOM ni à Node).
 */

/** Langues cibles prises en charge par la traduction automatique. */
export const TRANSLATION_LANGUAGES = ['fr', 'en', 'es', 'pt', 'ar', 'de'] as const;
export type TranslationLanguage = (typeof TRANSLATION_LANGUAGES)[number];

export const DEFAULT_STORY_LANGUAGE: TranslationLanguage = 'fr';

/** Noms (natifs) affichés dans les sélecteurs. */
export const STORY_LANGUAGE_NAMES: Record<TranslationLanguage, string> = {
  fr: 'Français',
  en: 'English',
  es: 'Español',
  pt: 'Português',
  ar: 'العربية',
  de: 'Deutsch',
};

export function isTranslationLanguage(value: unknown): value is TranslationLanguage {
  return typeof value === 'string' && (TRANSLATION_LANGUAGES as readonly string[]).includes(value);
}

// Anciennes valeurs libres (« Français », « Anglais »…) → code ISO.
const LEGACY_NAMES: Record<string, TranslationLanguage> = {
  francais: 'fr', french: 'fr',
  anglais: 'en', english: 'en',
  espagnol: 'es', espanol: 'es', spanish: 'es',
  portugais: 'pt', portugues: 'pt', portuguese: 'pt',
  arabe: 'ar', arabic: 'ar', 'العربية': 'ar',
  allemand: 'de', deutsch: 'de', german: 'de',
};

/**
 * Normalise la langue stockée d'une œuvre vers un code ISO (fr, en…).
 * Valeur vide → 'fr' (défaut historique) ; valeur inconnue → renvoyée telle
 * quelle en minuscules (on ne casse jamais une donnée existante).
 */
export function normalizeStoryLanguage(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return DEFAULT_STORY_LANGUAGE;
  const raw = value.trim().toLowerCase();
  const base = raw.split(/[-_]/)[0];
  if (isTranslationLanguage(base)) return base;
  const plain = raw.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return LEGACY_NAMES[plain] ?? LEGACY_NAMES[raw] ?? raw;
}

/** Faut-il proposer le bouton « Traduire en … » dans le lecteur ? */
export function shouldOfferTranslation(params: {
  storyLanguage: unknown;
  uiLanguage: unknown;
  allowTranslation?: boolean | null;
}): boolean {
  if (params.allowTranslation === false) return false;
  const target = normalizeStoryLanguage(params.uiLanguage);
  if (!isTranslationLanguage(target)) return false;
  return normalizeStoryLanguage(params.storyLanguage) !== target;
}

/** Clé localStorage de la préférence « traduire automatiquement ce livre ». */
export function translationPrefKey(storyId: string): string {
  return `plume_translate_${storyId}`;
}

/** Langues proposées dans le menu « Traduire en… » (toutes sauf celle de l'œuvre). */
export function translationTargets(storyLanguage: unknown): TranslationLanguage[] {
  const src = normalizeStoryLanguage(storyLanguage);
  return TRANSLATION_LANGUAGES.filter((l) => l !== src);
}

/** Cible par défaut : la langue de l'interface si elle diffère de l'œuvre, sinon la 1re autre. */
export function defaultTranslationTarget(storyLanguage: unknown, uiLanguage: unknown): TranslationLanguage {
  const ui = normalizeStoryLanguage(uiLanguage);
  const targets = translationTargets(storyLanguage);
  return (targets as string[]).includes(ui) ? (ui as TranslationLanguage) : targets[0];
}

export function isRtlLanguage(lang: unknown): boolean {
  return normalizeStoryLanguage(lang) === 'ar';
}

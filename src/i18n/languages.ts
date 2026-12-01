/** Langues prises en charge par PLUME (le français est la langue source). */
export const SUPPORTED_LANGUAGES = ['fr', 'en', 'es', 'pt', 'ar', 'de'] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: AppLanguage = 'fr';
export const LANGUAGE_STORAGE_KEY = 'plume_lang';
export const RTL_LANGUAGES: readonly AppLanguage[] = ['ar'];

/** Nom de chaque langue dans sa propre langue (affiché tel quel, jamais traduit). */
export const NATIVE_LANGUAGE_NAMES: Record<AppLanguage, string> = {
  fr: 'Français',
  en: 'English',
  es: 'Español',
  pt: 'Português',
  ar: 'العربية',
  de: 'Deutsch',
};

export function isSupportedLanguage(value: unknown): value is AppLanguage {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

/** Réduit un tag BCP 47 (« pt-BR », « en_US ») à une langue prise en charge, sinon null. */
export function matchLanguage(tag: string | null | undefined): AppLanguage | null {
  if (!tag) return null;
  const base = tag.toLowerCase().split(/[-_]/)[0];
  return isSupportedLanguage(base) ? base : null;
}

export function isRtl(lang: AppLanguage): boolean {
  return RTL_LANGUAGES.includes(lang);
}

function readStored(): string | null {
  try { return localStorage.getItem(LANGUAGE_STORAGE_KEY); } catch { return null; }
}

/** Langue initiale : choix enregistré > langue du téléphone > français. */
export function detectInitialLanguage(): AppLanguage {
  const stored = matchLanguage(readStored());
  if (stored) return stored;
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const candidates = [...(nav?.languages ?? []), nav?.language];
  for (const tag of candidates) {
    const lang = matchLanguage(tag);
    if (lang) return lang;
  }
  return DEFAULT_LANGUAGE;
}

export function persistLanguage(lang: AppLanguage): void {
  try { localStorage.setItem(LANGUAGE_STORAGE_KEY, lang); } catch { /* stockage indisponible */ }
}

/** Applique `<html lang>` et `dir` (rtl pour l'arabe). */
export function applyDocumentLanguage(lang: AppLanguage): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.dir = isRtl(lang) ? 'rtl' : 'ltr';
}

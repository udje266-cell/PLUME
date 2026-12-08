// Licence choisie par l'auteur pour son œuvre (partagée client/serveur).
// Par défaut : « Tous droits réservés » (régime du droit d'auteur : Convention de
// Berne, loi ivoirienne n° 2016-555). Les licences Creative Commons ouvrent la
// copie sous condition d'attribution ; ND interdit les œuvres dérivées (dont la
// traduction), NC l'usage commercial.

export const STORY_LICENSES = ['ALL_RIGHTS_RESERVED', 'CC_BY', 'CC_BY_NC', 'CC_BY_NC_ND', 'CC0'] as const;
export type StoryLicense = (typeof STORY_LICENSES)[number];
export const DEFAULT_STORY_LICENSE: StoryLicense = 'ALL_RIGHTS_RESERVED';

/** Longueur maximale d'une « courte citation » (droit de citation). */
export const SHORT_QUOTE_MAX_CHARS = 300;

const ALIASES: Record<string, StoryLicense> = { PUBLIC_DOMAIN: 'CC0' };

export function isStoryLicense(value: unknown): value is StoryLicense {
  return typeof value === 'string' && (STORY_LICENSES as readonly string[]).includes(value);
}

/** Valide une valeur envoyée par un client : licence connue (ou alias) sinon null. */
export function parseStoryLicense(value: unknown): StoryLicense | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().toUpperCase();
  if (isStoryLicense(v)) return v;
  return ALIASES[v] ?? null;
}

/** Valeur stockée => licence affichable (repli : tous droits réservés). */
export function normalizeStoryLicense(value: unknown): StoryLicense {
  return parseStoryLicense(value) ?? DEFAULT_STORY_LICENSE;
}

export function isAllRightsReserved(license: unknown): boolean {
  return normalizeStoryLicense(license) === 'ALL_RIGHTS_RESERVED';
}

/** La copie libre du texte (avec attribution) est-elle permise ? */
export function allowsCopy(license: unknown): boolean {
  return !isAllRightsReserved(license);
}

/** Œuvres dérivées (dont traduction automatique) autorisées ? */
export function allowsDerivatives(license: unknown): boolean {
  const l = normalizeStoryLicense(license);
  return l === 'CC_BY' || l === 'CC_BY_NC' || l === 'CC0';
}

/**
 * Traduction automatique autorisée par la licence ? Interdite pour ND. Pour
 * « Tous droits réservés », c'est l'auteur qui décide (consentement allowTranslation).
 */
export function licenseAllowsTranslation(license: unknown): boolean {
  return normalizeStoryLicense(license) !== 'CC_BY_NC_ND';
}

export const LICENSE_URLS: Record<StoryLicense, string | null> = {
  ALL_RIGHTS_RESERVED: null,
  CC_BY: 'https://creativecommons.org/licenses/by/4.0/',
  CC_BY_NC: 'https://creativecommons.org/licenses/by-nc/4.0/',
  CC_BY_NC_ND: 'https://creativecommons.org/licenses/by-nc-nd/4.0/',
  CC0: 'https://creativecommons.org/publicdomain/zero/1.0/',
};

export const LICENSE_SHORT_NAMES: Record<StoryLicense, string> = {
  ALL_RIGHTS_RESERVED: '©',
  CC_BY: 'CC BY 4.0',
  CC_BY_NC: 'CC BY-NC 4.0',
  CC_BY_NC_ND: 'CC BY-NC-ND 4.0',
  CC0: 'CC0 1.0',
};

function yearOf(date: unknown): number {
  const d = date ? new Date(String(date)) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear();
}

/** « © Auteur, 2026 — PLUME » : mention apposée sur les citations. */
export function copyrightNotice(author: string, date?: unknown): string {
  return `© ${author || 'Auteur'}, ${yearOf(date)} — PLUME`;
}

/** Tronque une citation à la longueur courte autorisée (sur une frontière de mot). */
export function clampQuote(text: string, max = SHORT_QUOTE_MAX_CHARS): string {
  const clean = (text || '').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Longueur de citation autorisée selon la licence (illimitée hors tous droits réservés). */
export function maxQuoteLength(license: unknown): number {
  return isAllRightsReserved(license) ? SHORT_QUOTE_MAX_CHARS : Number.POSITIVE_INFINITY;
}

/** Texte copié + attribution automatique (licences CC). */
export function withAttribution(text: string, p: { license: unknown; title: string; author: string; date?: unknown }): string {
  const l = normalizeStoryLicense(p.license);
  const url = LICENSE_URLS[l];
  const credit = `« ${p.title} », ${p.author} (${yearOf(p.date)}) — PLUME · ${LICENSE_SHORT_NAMES[l]}${url ? ` ${url}` : ''}`;
  return `${text}\n\n— ${credit}`;
}

/** Décision pour un événement copy : 'block' | 'attribute'. */
export function copyDecision(license: unknown): 'block' | 'attribute' {
  return allowsCopy(license) ? 'attribute' : 'block';
}

// Petites validations d'entrée côté serveur (logique pure, testée).

/** ?discovery=0..1 ; 0 est une valeur valide (100 % pertinence). Défaut 0.5. */
export function parseDiscovery(raw: unknown): number {
  const n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  return Number.isFinite(n) ? n : 0.5;
}

/** E-mail normalisé, ou null si la valeur n'est pas une chaîne non vide. */
export function normalizeEmailInput(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const e = raw.trim().toLowerCase();
  return e ? e : null;
}

/** Liste de chaînes bornée (nombre d'éléments et longueur), dédupliquée. */
export function boundedStringList(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== 'string') continue;
    const t = v.trim();
    if (!t || t.length > maxLen || out.includes(t)) continue;
    out.push(t);
    if (out.length >= maxItems) break;
  }
  return out;
}

/** Les routes /api inconnues doivent répondre 404 JSON, pas index.html. */
export function isApiPath(p: string): boolean {
  return p === '/api' || p.startsWith('/api/');
}

const BOOLEAN_PREFS = [
  'showFollowers', 'showFollowing', 'showFriends', 'showMentions', 'privateProfile',
  'showBooksRead', 'showBooksWritten', 'showPalmares', 'showPlumePopularity', 'showGender',
  'allowMessages', 'readingFullscreen', 'autoSaveEnabled', 'confirmDeleteStory',
] as const;
const STRING_PREFS = ['whoCanFollow', 'whoCanComment', 'readingTheme', 'readingFontSize', 'readingFontFamily'] as const;
const NULLABLE_STRING_PREFS = new Set(['readingTheme', 'readingFontSize', 'readingFontFamily']);
export const PREF_STRING_MAX = 40;

/** Nom du premier champ de préférence mal typé (→ 400), ou null si tout est valide. */
export function invalidPreferenceField(body: Record<string, unknown>): string | null {
  for (const k of BOOLEAN_PREFS) {
    if (body[k] !== undefined && typeof body[k] !== 'boolean') return k;
  }
  for (const k of STRING_PREFS) {
    const v = body[k];
    if (v === undefined || (v === null && NULLABLE_STRING_PREFS.has(k))) continue;
    if (typeof v !== 'string' || v.length > PREF_STRING_MAX) return k;
  }
  return null;
}

/**
 * Suggestions « A decouvrir » : uniquement des membres aux MEMES tendances
 * litteraires (genres favoris, lus ou ecrits en commun). Fonctions PURES.
 */

export interface TasteSource {
  favoriteGenres?: readonly string[];
  writtenGenres?: readonly string[];
  readGenres?: readonly string[];
}

export interface SuggestionCandidate<T> {
  user: T;
  tastes: TasteSource;
  /** Activite (oeuvres publiees + lectures recentes + abonnes) pour departager. */
  activity: number;
}

export interface RankedSuggestion<T> {
  user: T;
  sharedGenres: string[];
  activity: number;
}

const normalize = (g: string) => g.trim();

/** Ensemble des genres qui caracterisent un membre (sans doublon, ordre stable). */
export function tasteGenres(t: TasteSource): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const g of [...(t.favoriteGenres ?? []), ...(t.writtenGenres ?? []), ...(t.readGenres ?? [])]) {
    if (typeof g !== 'string') continue;
    const n = normalize(g);
    if (!n || seen.has(n.toLowerCase())) continue;
    seen.add(n.toLowerCase());
    out.push(n);
  }
  return out;
}

/** Genres de `mine` presents aussi chez l'autre (comparaison insensible a la casse). */
export function sharedGenres(mine: readonly string[], theirs: readonly string[]): string[] {
  const theirSet = new Set(theirs.map((g) => g.toLowerCase()));
  return mine.filter((g) => theirSet.has(g.toLowerCase()));
}

/**
 * Classe les candidats par affinite (nb de genres en commun, puis activite).
 * Un candidat sans AUCUN genre commun est exclu : jamais de suggestion au hasard.
 */
export function rankByTaste<T>(myTastes: TasteSource, candidates: readonly SuggestionCandidate<T>[]): RankedSuggestion<T>[] {
  const mine = tasteGenres(myTastes);
  if (mine.length === 0) return [];
  return candidates
    .map((c) => ({ user: c.user, sharedGenres: sharedGenres(mine, tasteGenres(c.tastes)), activity: c.activity }))
    .filter((c) => c.sharedGenres.length > 0)
    .sort((a, b) => b.sharedGenres.length - a.sharedGenres.length || b.activity - a.activity);
}

export const SUGGESTIONS_MAX_LIMIT = 30;
export const SUGGESTIONS_DEFAULT_LIMIT = 12;

/** Pagination bornee (?page=1&limit=12). */
export function parseSuggestionPage(query: { page?: unknown; limit?: unknown }): { page: number; limit: number } {
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const rawLimit = Math.floor(Number(query.limit)) || SUGGESTIONS_DEFAULT_LIMIT;
  return { page, limit: Math.min(SUGGESTIONS_MAX_LIMIT, Math.max(1, rawLimit)) };
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Citations sauvegardees : stockage local SCOPE PAR COMPTE. L'ancienne cle
 * globale `plume_saved_quotes` est migree UNE SEULE FOIS vers la cle du premier
 * compte qui la lit, puis supprimee (sinon elle fuyait vers chaque compte
 * connecte ensuite sur le meme appareil).
 */

export const LEGACY_QUOTES_KEY = 'plume_saved_quotes';

export const quotesKeyFor = (userId: string): string => `${LEGACY_QUOTES_KEY}_${userId}`;

type MinimalStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function parseList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Lit les citations du compte, en migrant (puis supprimant) la cle globale heritee. */
export function loadScopedQuotes(storage: MinimalStorage, userId: string): string[] {
  const key = quotesKeyFor(userId);
  const scoped = storage.getItem(key);
  const legacy = storage.getItem(LEGACY_QUOTES_KEY);
  if (legacy !== null) {
    // La cle heritee est toujours supprimee : elle ne doit plus servir a personne.
    storage.removeItem(LEGACY_QUOTES_KEY);
    if (scoped === null) {
      const migrated = parseList(legacy);
      storage.setItem(key, JSON.stringify(migrated));
      return migrated;
    }
  }
  return parseList(scoped);
}

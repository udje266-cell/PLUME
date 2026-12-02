import { describe, it, expect } from 'vitest';
import { loadScopedQuotes, LEGACY_QUOTES_KEY, quotesKeyFor } from './savedQuotesStorage';

function memStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    map: m,
  };
}

describe('loadScopedQuotes', () => {
  it('migre la cle heritee vers le premier compte puis la supprime', () => {
    const s = memStorage({ [LEGACY_QUOTES_KEY]: JSON.stringify(['a']) });
    expect(loadScopedQuotes(s, 'u1')).toEqual(['a']);
    expect(s.map.has(LEGACY_QUOTES_KEY)).toBe(false);
    expect(s.getItem(quotesKeyFor('u1'))).toBe(JSON.stringify(['a']));
  });

  it("ne fait pas fuir les citations vers un second compte", () => {
    const s = memStorage({ [LEGACY_QUOTES_KEY]: JSON.stringify(['a']) });
    loadScopedQuotes(s, 'u1');
    expect(loadScopedQuotes(s, 'u2')).toEqual([]);
  });

  it('supprime la cle heritee sans ecraser la cle du compte', () => {
    const s = memStorage({ [LEGACY_QUOTES_KEY]: '["x"]', [quotesKeyFor('u1')]: '["mine"]' });
    expect(loadScopedQuotes(s, 'u1')).toEqual(['mine']);
    expect(s.map.has(LEGACY_QUOTES_KEY)).toBe(false);
  });

  it('retourne une liste vide sur JSON invalide', () => {
    expect(loadScopedQuotes(memStorage({ [quotesKeyFor('u1')]: '{' }), 'u1')).toEqual([]);
  });
});

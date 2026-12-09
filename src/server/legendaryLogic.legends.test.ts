import { describe, it, expect } from 'vitest';
import { longestDailyStreak, completedInEveryGenre, hasMonthlyPresence, hasGreatSaga, hasAcclaimedFlawlessWork } from './legendaryLogic';

const DAY = 24 * 60 * 60 * 1000;

describe('nouvelles legendes', () => {
  it('mesure la plus longue serie de jours consecutifs', () => {
    expect(longestDailyStreak([])).toBe(0);
    const base = Date.UTC(2026, 0, 1, 12);
    expect(longestDailyStreak([base, base + 1000, base + DAY, base + 2 * DAY, base + 5 * DAY])).toBe(3);
  });

  it('exige N œuvres terminees dans chaque genre', () => {
    const m = new Map([['Romance', 3], ['fantasy', 3]]);
    expect(completedInEveryGenre(m, ['Romance', 'Fantasy'], 3)).toBe(true);
    expect(completedInEveryGenre(m, ['Romance', 'Fantasy', 'Drame'], 3)).toBe(false);
  });

  it('refuse la presence mensuelle avec un mois vide ou trop recente', () => {
    const created = Date.UTC(2023, 0, 15);
    const now = Date.UTC(2026, 2, 10);
    const every = Array.from({ length: 38 }, (_, i) => Date.UTC(2023, i, 20));
    expect(hasMonthlyPresence(created, now, every, 3)).toBe(true);
    expect(hasMonthlyPresence(created, now, every.filter((_, i) => i !== 10), 3)).toBe(false);
    expect(hasMonthlyPresence(Date.UTC(2025, 0, 1), now, every, 3)).toBe(false);
  });

  it('valide une grande saga terminee', () => {
    const w = (c: number) => ({ complete: true, publishedChapters: c });
    expect(hasGreatSaga([[w(20), w(20), w(20), w(20), w(20)]], 5, 100)).toBe(true);
    expect(hasGreatSaga([[w(20), w(20), w(20), w(20)]], 5, 100)).toBe(false);
  });

  it('valide un sans-faute long et aime', () => {
    expect(hasAcclaimedFlawlessWork([{ complete: true, publishedChapters: 30, maxEditGapMs: 0, likes: 100 }], 30, 1000, 100)).toBe(true);
    expect(hasAcclaimedFlawlessWork([{ complete: true, publishedChapters: 3, maxEditGapMs: 0, likes: 500 }], 30, 1000, 100)).toBe(false);
  });
});

import { migrateUnlocks, countHolders } from './legendary';

describe('migration v2 des legendes', () => {
  it('retire les legendes visibles obtenues avant v2 mais garde les secrets', () => {
    const { unlocks, changed } = migrateUnlocks({ author_sans_faute: '2026-12-01', reader_voyageur_temps: 'x', reader_lecteur_divin: '2026-01-01' });
    expect(changed).toBe(true);
    expect(unlocks.author_sans_faute).toBeUndefined();
    expect(unlocks.reader_voyageur_temps).toBeUndefined();
    expect(unlocks.reader_lecteur_divin).toBe('2026-01-01');
  });
  it('ne retire rien une fois migre', () => {
    const m = { __rules: 'v2', author_sans_faute: '2026-12-20' };
    expect(migrateUnlocks(m)).toEqual({ unlocks: m, changed: false });
  });
  it('compte les detenteurs', () => {
    expect(countHolders([{ author_phenomene: 'a' }, { author_phenomene: 'b', __rules: 'v2' }, {}]).author_phenomene).toBe(2);
  });
});

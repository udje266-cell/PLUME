import { describe, expect, test } from 'vitest';
import fr from '../locales/fr/taxonomy.json';
import { GENRES, LEGACY_GENRES, CATEGORIES, AMBIANCES, FORMATS } from '../data';
import { taxonomySlug, labelGenre } from './taxonomy';

describe('taxonomy', () => {
  test('construit un slug camelCase sans accents', () => {
    expect(taxonomySlug('Thriller & Policier')).toBe('thrillerPolicier');
    expect(taxonomySlug('Épouvante')).toBe('epouvante');
    expect(taxonomySlug('Micro-fictions')).toBe('microFictions');
  });

  test.each([
    ['genre', GENRES], ['category', CATEGORIES], ['ambiance', AMBIANCES], ['format', FORMATS],
  ] as const)('chaque valeur de %s a une traduction', (kind, values) => {
    const table = (fr as Record<string, Record<string, string>>)[kind];
    for (const value of values) expect(table[taxonomySlug(value)], value).toBeTruthy();
  });

  test('Nouvelle et Poesie sont des categories, plus des genres, mais restent traduites', () => {
    for (const legacy of LEGACY_GENRES) {
      expect(GENRES).not.toContain(legacy);
      expect(CATEGORIES).toContain(legacy);
      expect((fr as Record<string, Record<string, string>>).genre[taxonomySlug(legacy)], legacy).toBeTruthy();
    }
  });

  test('renvoie la valeur brute quand elle est inconnue', () => {
    expect(labelGenre('Genre inventé')).toBe('Genre inventé');
    expect(labelGenre('')).toBe('');
  });
});

import { describe, it, expect } from 'vitest';
import { parseDiscovery, normalizeEmailInput, boundedStringList, isApiPath } from './inputRules';

describe('parseDiscovery', () => {
  it('accepte 0 (100 % pertinence)', () => expect(parseDiscovery('0')).toBe(0));
  it('lit une valeur décimale', () => expect(parseDiscovery('0.8')).toBe(0.8));
  it('retombe sur 0.5 si absent ou invalide', () => {
    expect(parseDiscovery(undefined)).toBe(0.5);
    expect(parseDiscovery('abc')).toBe(0.5);
    expect(parseDiscovery(['1'])).toBe(0.5);
  });
});

describe('normalizeEmailInput', () => {
  it('normalise une chaîne', () => expect(normalizeEmailInput('  A@B.fr ')).toBe('a@b.fr'));
  it('rejette les non-chaînes et le vide', () => {
    expect(normalizeEmailInput(['a@b.fr'])).toBeNull();
    expect(normalizeEmailInput(42)).toBeNull();
    expect(normalizeEmailInput('  ')).toBeNull();
  });
});

describe('boundedStringList', () => {
  it('filtre, déduplique et borne', () => {
    expect(boundedStringList([' a ', 'a', 3, '', 'bbbb', 'c', 'd'], 2, 3)).toEqual(['a', 'c']);
  });
  it('renvoie [] pour une non-liste', () => expect(boundedStringList('x', 5, 5)).toEqual([]));
});

describe('isApiPath', () => {
  it('reconnaît les routes API', () => {
    expect(isApiPath('/api/foo')).toBe(true);
    expect(isApiPath('/api')).toBe(true);
    expect(isApiPath('/apiculture')).toBe(false);
    expect(isApiPath('/story/1')).toBe(false);
  });
});

import { invalidPreferenceField } from './inputRules';
describe('invalidPreferenceField', () => {
  it('accepte des préférences bien typées', () => {
    expect(invalidPreferenceField({ allowMessages: false, whoCanComment: 'everyone', readingFontSize: null })).toBeNull();
  });
  it('signale un booléen mal typé', () => expect(invalidPreferenceField({ allowMessages: 'non' })).toBe('allowMessages'));
  it('signale une chaîne mal typée ou trop longue', () => {
    expect(invalidPreferenceField({ whoCanComment: 3 })).toBe('whoCanComment');
    expect(invalidPreferenceField({ whoCanComment: null })).toBe('whoCanComment');
    expect(invalidPreferenceField({ readingTheme: 'x'.repeat(41) })).toBe('readingTheme');
  });
});

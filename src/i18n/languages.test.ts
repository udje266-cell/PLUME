import { afterEach, describe, expect, test, vi } from 'vitest';
import { LANGUAGE_STORAGE_KEY, detectInitialLanguage, isRtl, matchLanguage } from './languages';

describe('matchLanguage', () => {
  test('réduit un tag régional à la langue prise en charge', () => {
    expect(matchLanguage('pt-BR')).toBe('pt');
    expect(matchLanguage('en_US')).toBe('en');
    expect(matchLanguage('AR')).toBe('ar');
  });
  test('retourne null pour une langue non prise en charge', () => {
    expect(matchLanguage('it-IT')).toBeNull();
    expect(matchLanguage(undefined)).toBeNull();
  });
});

describe('isRtl', () => {
  test("l'arabe est RTL, les autres non", () => {
    expect(isRtl('ar')).toBe(true);
    expect(isRtl('fr')).toBe(false);
  });
});

describe('detectInitialLanguage', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  test('préfère la langue enregistrée', () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === LANGUAGE_STORAGE_KEY ? 'de' : null) });
    vi.stubGlobal('navigator', { language: 'es-ES', languages: ['es-ES'] });
    expect(detectInitialLanguage()).toBe('de');
  });
  test('sinon la langue du téléphone', () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    vi.stubGlobal('navigator', { language: 'es-ES', languages: ['it-IT', 'es-ES'] });
    expect(detectInitialLanguage()).toBe('es');
  });
  test('sinon le français', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('bloqué'); } });
    vi.stubGlobal('navigator', { language: 'it-IT', languages: ['it-IT'] });
    expect(detectInitialLanguage()).toBe('fr');
  });
});

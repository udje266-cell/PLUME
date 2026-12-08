import { describe, it, expect } from 'vitest';
import {
  parseStoryLicense, normalizeStoryLicense, allowsCopy, allowsDerivatives, clampQuote, licenseAllowsTranslation,
  maxQuoteLength, withAttribution, copyDecision, copyrightNotice, SHORT_QUOTE_MAX_CHARS,
} from './storyLicense';

describe('storyLicense', () => {
  it('valide les licences connues et rejette le reste', () => {
    expect(parseStoryLicense('CC_BY')).toBe('CC_BY');
    expect(parseStoryLicense('public_domain')).toBe('CC0');
    expect(parseStoryLicense('GPL')).toBeNull();
    expect(parseStoryLicense(42)).toBeNull();
  });

  it('retombe sur Tous droits réservés par défaut', () => {
    expect(normalizeStoryLicense(undefined)).toBe('ALL_RIGHTS_RESERVED');
    expect(normalizeStoryLicense('x')).toBe('ALL_RIGHTS_RESERVED');
  });

  it('bloque la copie pour Tous droits réservés, attribue pour CC', () => {
    expect(copyDecision('ALL_RIGHTS_RESERVED')).toBe('block');
    expect(allowsCopy(null)).toBe(false);
    expect(copyDecision('CC_BY_NC_ND')).toBe('attribute');
  });

  it('interdit les dérivés (traduction) pour ND et tous droits réservés', () => {
    expect(allowsDerivatives('CC_BY_NC_ND')).toBe(false);
    expect(allowsDerivatives('ALL_RIGHTS_RESERVED')).toBe(false);
    expect(allowsDerivatives('CC_BY_NC')).toBe(true);
    expect(allowsDerivatives('CC0')).toBe(true);
    expect(licenseAllowsTranslation('CC_BY_NC_ND')).toBe(false);
    expect(licenseAllowsTranslation('ALL_RIGHTS_RESERVED')).toBe(true);
  });

  it('limite les citations à une courte citation', () => {
    const long = 'mot '.repeat(200);
    const q = clampQuote(long);
    expect(q.length).toBeLessThanOrEqual(SHORT_QUOTE_MAX_CHARS + 1);
    expect(q.endsWith('…')).toBe(true);
    expect(clampQuote('court')).toBe('court');
    expect(maxQuoteLength('ALL_RIGHTS_RESERVED')).toBe(SHORT_QUOTE_MAX_CHARS);
    expect(maxQuoteLength('CC_BY')).toBe(Infinity);
  });

  it('ajoute attribution et mention', () => {
    const out = withAttribution('Texte', { license: 'CC_BY', title: 'T', author: 'A', date: '2026-01-02' });
    expect(out).toContain('Texte');
    expect(out).toContain('CC BY 4.0');
    expect(out).toContain('creativecommons.org/licenses/by/4.0');
    expect(copyrightNotice('Awa', '2026-05-01')).toBe('© Awa, 2026 — PLUME');
  });
});

import { describe, it, expect } from 'vitest';
import { normalizeStoryLanguage, shouldOfferTranslation, translationPrefKey } from './storyLanguage';
import { chapterContentHash, splitIntoChunks, preserveEdgeWhitespace, cleanModelOutput } from '../server/translation';

describe('normalizeStoryLanguage', () => {
  it('maps legacy names and tags to ISO codes', () => {
    expect(normalizeStoryLanguage('Français')).toBe('fr');
    expect(normalizeStoryLanguage('Anglais')).toBe('en');
    expect(normalizeStoryLanguage('pt-BR')).toBe('pt');
    expect(normalizeStoryLanguage('')).toBe('fr');
    expect(normalizeStoryLanguage(undefined)).toBe('fr');
  });
  it('keeps unknown values instead of breaking them', () => {
    expect(normalizeStoryLanguage('Klingon')).toBe('klingon');
  });
});

describe('shouldOfferTranslation', () => {
  it('offers when languages differ and author allows', () => {
    expect(shouldOfferTranslation({ storyLanguage: 'Français', uiLanguage: 'en', allowTranslation: true })).toBe(true);
  });
  it('hides when same language', () => {
    expect(shouldOfferTranslation({ storyLanguage: 'fr', uiLanguage: 'fr-FR' })).toBe(false);
  });
  it('hides when author refused', () => {
    expect(shouldOfferTranslation({ storyLanguage: 'en', uiLanguage: 'fr', allowTranslation: false })).toBe(false);
  });
  it('hides for unsupported ui language', () => {
    expect(shouldOfferTranslation({ storyLanguage: 'fr', uiLanguage: 'ja' })).toBe(false);
  });
  it('builds a per-book key', () => {
    expect(translationPrefKey('abc')).toBe('plume_translate_abc');
  });
});

describe('chapterContentHash', () => {
  it('is stable and changes with title or content', () => {
    const a = chapterContentHash('T', 'C');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(chapterContentHash('T', 'C')).toBe(a);
    expect(chapterContentHash('T2', 'C')).not.toBe(a);
    expect(chapterContentHash('T', 'C2')).not.toBe(a);
    expect(chapterContentHash('TC', '')).not.toBe(chapterContentHash('T', 'C'));
  });
});

describe('splitIntoChunks', () => {
  it('returns [] for empty content', () => {
    expect(splitIntoChunks('')).toEqual([]);
  });
  it('splits plain text on paragraph boundaries and is lossless', () => {
    const paras = Array.from({ length: 10 }, (_, i) => `Paragraphe ${i} `.repeat(10).trim());
    const content = paras.join('\n\n');
    const chunks = splitIntoChunks(content, 300);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join('')).toBe(content);
    chunks.forEach((c) => expect(c.length).toBeLessThanOrEqual(300));
    // aucune coupe au milieu d'un paragraphe
    chunks.slice(0, -1).forEach((c) => expect(c).toMatch(/\n\s*\n$/));
  });
  it('splits HTML after closing tags', () => {
    const content = '<p>Un.</p><p>Deux.</p><p>Trois.</p>';
    const chunks = splitIntoChunks(content, 15);
    expect(chunks).toEqual(['<p>Un.</p>', '<p>Deux.</p>', '<p>Trois.</p>']);
  });
  it('splits an oversized paragraph on sentences', () => {
    const content = 'Phrase une. Phrase deux. Phrase trois. Phrase quatre.';
    const chunks = splitIntoChunks(content, 25);
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach((c) => expect(c.length).toBeLessThanOrEqual(25));
  });
});

describe('helpers', () => {
  it('preserves edge whitespace', () => {
    expect(preserveEdgeWhitespace('Bonjour\n\n', ' Hello ')).toBe('Hello\n\n');
  });
  it('strips code fences', () => {
    expect(cleanModelOutput('```text\nHello\n```')).toBe('Hello');
  });
});

import { translationTargets, defaultTranslationTarget, isRtlLanguage } from './storyLanguage';
describe('translation targets', () => {
  it('lists every language except the story one', () => {
    expect(translationTargets('Français')).toEqual(['en', 'es', 'pt', 'ar', 'de']);
  });
  it('defaults to ui language, else first other', () => {
    expect(defaultTranslationTarget('fr', 'de')).toBe('de');
    expect(defaultTranslationTarget('fr', 'fr')).toBe('en');
    expect(defaultTranslationTarget('en', 'ja')).toBe('fr');
  });
  it('detects rtl', () => { expect(isRtlLanguage('ar')).toBe(true); expect(isRtlLanguage('fr')).toBe(false); });
});

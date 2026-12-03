import { describe, expect, it } from 'vitest';
import { NARRATORS, choosePlaybackMode, effectivePremiumVoice, narratorById, narratorSampleUrl, paragraphAtTime, sanitizePremiumVoice, shouldTryPremium, timeForParagraph } from './premiumVoice';

describe('premiumVoice', () => {
  it('sanitizes stored choice', () => {
    expect(sanitizePremiumVoice('serena')).toBe('serena');
    expect(sanitizePremiumVoice('bob')).toBe('auto');
    expect(sanitizePremiumVoice(undefined)).toBe('auto');
    expect(sanitizePremiumVoice('standard')).toBe('standard');
  });

  it('tries premium only for a chosen voice, fr/en, untranslated', () => {
    expect(shouldTryPremium('ryan', 'fr', false)).toBe(true);
    expect(shouldTryPremium('auto', 'fr', false)).toBe(true);
    expect(shouldTryPremium('standard', 'fr', false)).toBe(false);
    expect(shouldTryPremium('ryan', 'de', false)).toBe(false);
    expect(shouldTryPremium('ryan', 'en', true)).toBe(false);
  });

  it('chooses premium when audio is ready and matches paragraphs', () => {
    const info = { available: true, url: 'u', paragraphOffsets: [0, 2] };
    expect(choosePlaybackMode('aiden', info, 2)).toBe('premium');
    expect(choosePlaybackMode('aiden', info, 3)).toBe('fallback-pending');
    expect(choosePlaybackMode('aiden', { available: false }, 2)).toBe('fallback-pending');
    expect(choosePlaybackMode('aiden', null, 2)).toBe('fallback-pending');
    expect(choosePlaybackMode('auto', info, 2)).toBe('premium');
    expect(choosePlaybackMode('auto', { available: false }, 2)).toBe('fallback');
    expect(choosePlaybackMode('standard', info, 2)).toBe('fallback');
  });

  it('finds the paragraph at a given time', () => {
    const offs = [0, 3.2, 7.5, 12];
    expect(paragraphAtTime(offs, 0)).toBe(0);
    expect(paragraphAtTime(offs, 3.19)).toBe(0);
    expect(paragraphAtTime(offs, 3.2)).toBe(1);
    expect(paragraphAtTime(offs, 100)).toBe(3);
    expect(paragraphAtTime([], 5)).toBe(0);
  });

  it('seeks to the requested paragraph', () => {
    expect(timeForParagraph([0, 3.2, 7.5], 2)).toBe(7.5);
    expect(timeForParagraph([0, 3.2], 9)).toBe(3.2);
    expect(timeForParagraph([], 1)).toBe(0);
  });

  it('lists the four narrators with a language-matched sample', () => {
    expect(NARRATORS.map((n) => n.name)).toEqual(['Ryan', 'Aiden', 'Serena', 'Clara']);
    expect(narratorById('chatterbox_f')?.name).toBe('Clara');
    expect(narratorById('auto')).toBeUndefined();
    expect(narratorSampleUrl(NARRATORS[0], 'fr-FR')).toBe('/voices/samples/fr_qwen_ryan.mp3');
    expect(narratorSampleUrl(NARRATORS[3], 'de')).toBe('/voices/samples/en_chatterbox_default.mp3');
  });
});

describe('effectivePremiumVoice', () => {
  it('brings any premium or auto choice back to the standard voice when locked', () => {
    for (const v of ['auto', 'ryan', 'aiden', 'serena', 'chatterbox_f', 'standard'] as const) {
      expect(effectivePremiumVoice(v, false)).toBe('standard');
    }
  });
  it('keeps the choice when server voices are enabled', () => {
    expect(effectivePremiumVoice('ryan', true)).toBe('ryan');
  });
});

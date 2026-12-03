import { describe, expect, it, vi } from 'vitest';
import { decideChapterStart, shouldPreSynthesize, withTimeout } from './audioStart';

const ready = { available: true, voice: 'ryan', url: '/a.mp3', paragraphOffsets: [0, 1, 2] };
const base = { voice: 'ryan' as const, storyLang: 'fr', translated: false, paragraphCount: 3 };

describe('decideChapterStart', () => {
  it('plays premium when cached info matches the chapter', () => {
    expect(decideChapterStart({ ...base, info: ready })).toEqual({ kind: 'premium', url: '/a.mp3', offsets: [0, 1, 2] });
  });
  it('reports unknown while the premium request is in flight', () => {
    expect(decideChapterStart({ ...base, info: undefined })).toEqual({ kind: 'unknown' });
  });
  it('speaks and requests generation when a chosen narrator is missing', () => {
    expect(decideChapterStart({ ...base, info: { available: false } })).toEqual({ kind: 'speak', request: true });
  });
  it('speaks without request in auto mode', () => {
    expect(decideChapterStart({ ...base, voice: 'auto', info: null })).toEqual({ kind: 'speak', request: false });
  });
  it('never waits for the network with the standard voice, a translation or an uncovered language', () => {
    expect(decideChapterStart({ ...base, voice: 'standard', info: undefined })).toEqual({ kind: 'speak', request: false });
    expect(decideChapterStart({ ...base, translated: true, info: undefined })).toEqual({ kind: 'speak', request: false });
    expect(decideChapterStart({ ...base, storyLang: 'de', info: undefined })).toEqual({ kind: 'speak', request: false });
  });
  it('falls back when offsets do not match the paragraph count', () => {
    expect(decideChapterStart({ ...base, info: ready, paragraphCount: 4 })).toEqual({ kind: 'speak', request: true });
  });
});

describe('shouldPreSynthesize', () => {
  const ok = { audiobookEnabled: true, isSpeaking: false, piperSupported: true, premiumReady: false, serverFirst: false, text: 'Il était une fois.' };
  it('pre-synthesizes when Piper will read the first paragraph', () => {
    expect(shouldPreSynthesize(ok)).toBe(true);
  });
  it.each([
    ['audio disabled', { audiobookEnabled: false }],
    ['already speaking', { isSpeaking: true }],
    ['no Piper support', { piperSupported: false }],
    ['premium ready', { premiumReady: true }],
    ['server voice first', { serverFirst: true }],
    ['no words', { text: '* * *' }],
  ])('skips when %s', (_label, patch) => {
    expect(shouldPreSynthesize({ ...ok, ...patch })).toBe(false);
  });
});

describe('withTimeout', () => {
  it('returns the value when it arrives in time', async () => {
    await expect(withTimeout(Promise.resolve(1), 50, 0)).resolves.toBe(1);
  });
  it('returns the fallback after the delay or on rejection', async () => {
    vi.useFakeTimers();
    const slow = withTimeout(new Promise<number>(() => {}), 300, -1);
    vi.advanceTimersByTime(300);
    await expect(slow).resolves.toBe(-1);
    vi.useRealTimers();
    await expect(withTimeout(Promise.reject(new Error('x')), 50, 7)).resolves.toBe(7);
  });
});

import { describe, expect, it } from 'vitest';
import { countdownParts } from './chapterAnnouncements';

describe('countdownParts', () => {
  it('decoupe le temps restant', () => {
    const ms = ((3 * 24 + 2) * 3600 + 13 * 60 + 9) * 1000;
    expect(countdownParts(ms)).toEqual({ days: 3, hours: 2, minutes: 13, seconds: 9, done: false });
  });
  it('s arrete a zero', () => {
    expect(countdownParts(-5000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0, done: true });
  });
});

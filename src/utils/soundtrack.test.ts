import { describe, expect, it } from 'vitest';
import { cueAt, cueKey, mapParagraph, normalizeSoundtrack, parseSpotify, parseYouTube } from './soundtrack';

const SP = '4uLU6hMCjMI75M1A2tKUQC';

describe('parseYouTube', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
    ['https://m.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://music.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ])('reads %s', (input, id) => expect(parseYouTube(input)).toBe(id));

  it('rejects other sites and bad ids', () => {
    expect(parseYouTube('https://evil.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(parseYouTube('https://youtube.com/watch?v=short')).toBeNull();
  });
});

describe('parseSpotify', () => {
  it('reads links and URIs', () => {
    expect(parseSpotify(`https://open.spotify.com/track/${SP}?si=x`)).toBe(`track:${SP}`);
    expect(parseSpotify(`https://open.spotify.com/intl-fr/playlist/${SP}`)).toBe(`playlist:${SP}`);
    expect(parseSpotify(`spotify:album:${SP}`)).toBe(`album:${SP}`);
  });
  it('rejects artists and other hosts', () => {
    expect(parseSpotify(`https://open.spotify.com/artist/${SP}`)).toBeNull();
    expect(parseSpotify(`https://spotify.evil.com/track/${SP}`)).toBeNull();
  });
});

describe('normalizeSoundtrack', () => {
  it('keeps valid cues sorted, one per paragraph', () => {
    const out = normalizeSoundtrack([
      { from: 5, source: 'ambient', ref: 'rain' },
      { from: 0, source: 'youtube', ref: 'dQw4w9WgXcQ', title: '  Theme  ' },
      { from: 5, source: 'ambient', ref: 'storm' },
      { from: 9, source: 'ambient', ref: 'nope' },
      { from: -1, source: 'silence', ref: '' },
      { from: 12, source: 'silence', ref: '' },
    ]);
    expect(out).toEqual([
      { from: 0, source: 'youtube', ref: 'dQw4w9WgXcQ', title: 'Theme' },
      { from: 5, source: 'ambient', ref: 'storm' },
      { from: 12, source: 'silence', ref: '' },
    ]);
  });
  it('returns null for empty or invalid input', () => {
    expect(normalizeSoundtrack([])).toBeNull();
    expect(normalizeSoundtrack('x')).toBeNull();
    expect(normalizeSoundtrack([{ from: 0, source: 'silence', ref: '' }])).toBeNull();
  });
});

describe('cueAt', () => {
  const cues = normalizeSoundtrack([
    { from: 3, source: 'ambient', ref: 'rain' },
    { from: 8, source: 'silence', ref: '' },
    { from: 10, source: 'ambient', ref: 'fire' },
  ]);
  it('picks the cue covering the paragraph', () => {
    expect(cueAt(cues, 0)).toBeNull();
    expect(cueAt(cues, 4)?.ref).toBe('rain');
    expect(cueAt(cues, 8)).toBeNull();
    expect(cueAt(cues, 50)?.ref).toBe('fire');
  });
  it('keys identical cues the same', () => {
    expect(cueKey(cueAt(cues, 3))).toBe(cueKey(cueAt(cues, 7)));
  });
});

describe('mapParagraph', () => {
  it('scales indexes between versions', () => {
    expect(mapParagraph(5, 10, 20)).toBe(10);
    expect(mapParagraph(9, 10, 5)).toBe(4);
    expect(mapParagraph(3, 10, 10)).toBe(3);
  });
});

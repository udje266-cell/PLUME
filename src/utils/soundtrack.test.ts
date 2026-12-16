import { describe, expect, it } from 'vitest';
import { cueAt, cueBoundaries, cueKey, formatClock, mapParagraph, normalizeSoundtrack, parseClock, parseSpotify, parseYouTube } from './soundtrack';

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

describe('music clip (start/end)', () => {
  it('parses and formats clock values', () => {
    expect(parseClock('0:04')).toBe(4);
    expect(parseClock('01:12')).toBe(72);
    expect(parseClock('1:02:03')).toBe(3723);
    expect(parseClock('90')).toBe(90);
    expect(parseClock('')).toBeUndefined();
    expect(parseClock('1:75')).toBeNull();
    expect(parseClock('abc')).toBeNull();
    expect(formatClock(72)).toBe('1:12');
    expect(formatClock(3723)).toBe('1:02:03');
  });

  it('keeps a valid clip on YouTube/Spotify only', () => {
    const out = normalizeSoundtrack([
      { from: 0, source: 'youtube', ref: 'dQw4w9WgXcQ', start: 4, end: 72 },
      { from: 2, source: 'ambient', ref: 'rain', start: 4, end: 72 },
      { from: 3, source: 'youtube', ref: 'dQw4w9WgXcQ', start: 80, end: 10 },
    ]);
    expect(out?.[0]).toMatchObject({ start: 4, end: 72 });
    expect(out?.[1].start).toBeUndefined();
    expect(out?.[2]).toMatchObject({ start: 80 });
    expect(out?.[2].end).toBeUndefined();
  });

  it('distinguishes cues on the same video with different clips', () => {
    const a = normalizeSoundtrack([{ from: 0, source: 'youtube', ref: 'dQw4w9WgXcQ', start: 4 }]);
    const b = normalizeSoundtrack([{ from: 0, source: 'youtube', ref: 'dQw4w9WgXcQ', start: 9 }]);
    expect(cueKey(a![0])).not.toBe(cueKey(b![0]));
  });
});

describe('author audio files', () => {
  const url = 'https://res.cloudinary.com/demo/video/upload/v1/plume/ost.mp3';
  it('requires the rights certification', () => {
    expect(normalizeSoundtrack([{ from: 0, source: 'audio', ref: url }])).toBeNull();
    expect(normalizeSoundtrack([{ from: 0, source: 'audio', ref: url, certified: true, start: 4, end: 72 }])?.[0])
      .toEqual({ from: 0, source: 'audio', ref: url, certified: true, start: 4, end: 72 });
  });
  it('only accepts Cloudinary video URLs', () => {
    for (const bad of ['https://evil.com/a.mp3', 'https://res.cloudinary.com/demo/image/upload/a.mp3', 'javascript:alert(1)', 'https://res.cloudinary.com/demo/video/upload/../x']) {
      expect(normalizeSoundtrack([{ from: 0, source: 'audio', ref: bad, certified: true }])).toBeNull();
    }
  });
});

describe('passage end paragraph (to)', () => {
  it('stops the music after the end paragraph until the next cue', () => {
    const cues = normalizeSoundtrack([
      { from: 2, source: 'ambient', ref: 'rain', to: 5 },
      { from: 10, source: 'ambient', ref: 'fire' },
    ]);
    expect(cueAt(cues, 2)?.ref).toBe('rain');
    expect(cueAt(cues, 5)?.ref).toBe('rain');
    expect(cueAt(cues, 6)).toBeNull();
    expect(cueAt(cues, 10)?.ref).toBe('fire');
    expect(cueBoundaries(cues)).toEqual([2, 6, 10]);
  });
  it('ignores an end before the start or on a silence', () => {
    const cues = normalizeSoundtrack([
      { from: 4, source: 'ambient', ref: 'rain', to: 1 },
      { from: 8, source: 'silence', ref: '', to: 9 },
    ]);
    expect(cues?.[0].to).toBeUndefined();
    expect(cues?.[1].to).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { computeTrendScores, decay, type TrendEvent, type TrendStoryInfo } from './trending';

const NOW = Date.UTC(2026, 11, 14, 12, 0, 0);
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000);
const story = (id: string, chapterPublishedAt: (Date | null)[] = []): TrendStoryInfo => ({ id, authorId: `author-${id}`, chapterPublishedAt });
const reads = (storyId: string, users: number, h: number, prefix = 'u'): TrendEvent[] =>
  Array.from({ length: users }, (_, i) => ({ storyId, userId: `${prefix}${i}`, kind: 'read' as const, at: hoursAgo(h) }));

describe('decay', () => {
  it('halves every 48 hours', () => {
    expect(decay(0)).toBe(1);
    expect(decay(48 * 3_600_000)).toBeCloseTo(0.5);
  });
});

describe('computeTrendScores', () => {
  it('needs a minimum of distinct readers', () => {
    const s = computeTrendScores([story('a')], reads('a', 2, 1), NOW);
    expect(s.get('a')).toBe(0);
  });

  it('ranks recent activity above old activity with the same readers', () => {
    const s = computeTrendScores([story('fresh'), story('old')], [...reads('fresh', 10, 2), ...reads('old', 10, 140)], NOW);
    expect(s.get('fresh')!).toBeGreaterThan(s.get('old')!);
  });

  it('ignores activity older than two weeks and in the future', () => {
    const s = computeTrendScores([story('a')], [...reads('a', 10, 15 * 24), ...reads('a', 10, -5, 'f')], NOW);
    expect(s.get('a')).toBe(0);
  });

  it('does not count the author', () => {
    const events: TrendEvent[] = [...reads('a', 2, 1), { storyId: 'a', userId: 'author-a', kind: 'favorite', at: hoursAgo(1) }];
    expect(computeTrendScores([story('a')], events, NOW).get('a')).toBe(0);
  });

  it('caps what a single reader can add', () => {
    const spam: TrendEvent[] = Array.from({ length: 50 }, () => ({ storyId: 'a', userId: 'u0', kind: 'chapterLike' as const, at: hoursAgo(1) }));
    const calm = computeTrendScores([story('a')], reads('a', 3, 1), NOW).get('a')!;
    const spammed = computeTrendScores([story('a')], [...reads('a', 3, 1), ...spam], NOW).get('a')!;
    // Plafond de 8 points, avant les bonus de croissance (x1,5) et de chapitre (x1,2).
    expect(spammed - calm).toBeLessThanOrEqual(8 * 1.5 * 1.2);
  });

  it('gives a bonus to a story that is growing', () => {
    const growing = computeTrendScores([story('a')], reads('a', 10, 24), NOW).get('a')!;
    const steady = computeTrendScores([story('a')], [...reads('a', 10, 24), ...reads('a', 10, 200, 'p')], NOW).get('a')!;
    expect(growing).toBeGreaterThan(steady);
  });

  it('gives a small boost for a new chapter', () => {
    const withNew = computeTrendScores([story('a', [hoursAgo(5)])], reads('a', 5, 2), NOW).get('a')!;
    const without = computeTrendScores([story('a', [hoursAgo(24 * 30)])], reads('a', 5, 2), NOW).get('a')!;
    expect(withNew).toBeGreaterThan(without);
  });

  it('lets a big old hit with no recent readers fall out of trends', () => {
    const s = computeTrendScores([story('hit'), story('new')], [...reads('hit', 500, 24 * 20), ...reads('new', 4, 10)], NOW);
    expect(s.get('hit')).toBe(0);
    expect(s.get('new')!).toBeGreaterThan(0);
  });

  it('counts chapter likes as much as a read', () => {
    const base = computeTrendScores([story('a')], reads('a', 3, 1), NOW).get('a')!;
    const liked = computeTrendScores([story('a')], [...reads('a', 3, 1), ...reads('a', 3, 1).map((e) => ({ ...e, kind: 'chapterLike' as const }))], NOW).get('a')!;
    expect(liked).toBeCloseTo(base * 2);
  });

  it('weights low-trust accounts down', () => {
    const trusted = computeTrendScores([story('a')], reads('a', 5, 1), NOW).get('a')!;
    const bots = computeTrendScores([story('a')], reads('a', 5, 1).map((e) => ({ ...e, trust: 0.1 })), NOW).get('a')!;
    expect(bots).toBeLessThan(trusted);
  });
});

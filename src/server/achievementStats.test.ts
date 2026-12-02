import { describe, it, expect, vi } from 'vitest';
import { computeAuthorActivityStats, longestConsecutiveStreak, normalizeTimeZone, EMPTY_AUTHOR_ACTIVITY } from './achievementStats';

describe('longestConsecutiveStreak', () => {
  it('returns 0 for no activity', () => {
    expect(longestConsecutiveStreak([])).toBe(0);
  });
  it('counts only consecutive days, ignoring duplicates and order', () => {
    expect(longestConsecutiveStreak(['2026-01-03', '2026-01-01', '2026-01-02', '2026-01-02', '2026-01-10'])).toBe(3);
    expect(longestConsecutiveStreak(['2026-01-01', '2026-01-03'])).toBe(1);
  });
  it('handles month and year boundaries', () => {
    expect(longestConsecutiveStreak(['2025-12-31', '2026-01-01', '2026-02-28', '2026-03-01'])).toBe(2);
  });
});

describe('normalizeTimeZone', () => {
  it('keeps valid IANA zones and falls back to UTC otherwise', () => {
    expect(normalizeTimeZone('Europe/Paris')).toBe('Europe/Paris');
    expect(normalizeTimeZone('Not/AZone')).toBe('UTC');
    expect(normalizeTimeZone("UTC'; DROP TABLE x")).toBe('UTC');
    expect(normalizeTimeZone(undefined)).toBe('UTC');
  });
});

describe('computeAuthorActivityStats', () => {
  it('returns zeros for a blank account', async () => {
    const db = { $queryRaw: vi.fn().mockResolvedValueOnce([{}]).mockResolvedValueOnce([{}]).mockResolvedValueOnce([]) };
    expect(await computeAuthorActivityStats(db, 'u1')).toEqual(EMPTY_AUTHOR_ACTIVITY);
  });
  it('maps SQL aggregates (bigint) and computes streaks from distinct days', async () => {
    const db = {
      $queryRaw: vi.fn()
        .mockResolvedValueOnce([{ followersCount: 2n, commentsReceived: 4n, reactorsCount: 5n, storiesWithCover: 1n, storiesWithSummary: 1n }])
        .mockResolvedValueOnce([{ morningSessions: 1n, nightSessions: 2n, concurrentStories: 2n }])
        .mockResolvedValueOnce([{ d: '2026-01-01' }, { d: '2026-01-02' }, { d: '2026-01-05' }]),
    };
    const s = await computeAuthorActivityStats(db, 'u1', 'Europe/Paris');
    expect(s).toMatchObject({ followersCount: 2, commentsReceived: 4, reactorsCount: 5, nightSessions: 2, concurrentStories: 2, writingDays: 3, longestWritingStreak: 2 });
    expect(db.$queryRaw.mock.calls[1][0].values).toContain('Europe/Paris');
  });
});

describe('computeAuthorActivityStats with WritingActivity', () => {
  it('unions the WritingActivity journal with legacy timestamps', async () => {
    const db = { $queryRaw: vi.fn().mockResolvedValueOnce([{}]).mockResolvedValueOnce([{}]).mockResolvedValueOnce([{ d: '2026-01-01' }, { d: '2026-01-02' }]) };
    const stats = await computeAuthorActivityStats(db, 'u1');
    const sql = db.$queryRaw.mock.calls[1][0].strings.join('?');
    expect(sql).toContain('"WritingActivity"');
    expect(sql).toContain('"contentUpdatedAt"');
    expect(stats.writingDays).toBe(2);
    expect(stats.longestWritingStreak).toBe(2);
  });
});

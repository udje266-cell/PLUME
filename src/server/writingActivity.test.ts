import { describe, it, expect, vi } from 'vitest';
import { countWords, localTimeParts, recordWritingActivity, timeZoneFromRequest, WRITING_ACTIVITY_WINDOW_MS } from './writingActivity';

const makeDb = (recent: { id: string } | null = null) => ({
  writingActivity: {
    findFirst: vi.fn().mockResolvedValue(recent),
    update: vi.fn().mockResolvedValue({}),
    create: vi.fn().mockResolvedValue({}),
  },
});

describe('localTimeParts', () => {
  it('computes local hour and day in the given time zone', () => {
    const at = new Date('2026-03-10T23:30:00Z');
    expect(localTimeParts(at, 'Europe/Paris')).toEqual({ localHour: 0, localDay: '2026-03-11' });
    expect(localTimeParts(at, 'UTC')).toEqual({ localHour: 23, localDay: '2026-03-10' });
  });

  it('falls back to UTC for an invalid zone', () => {
    expect(localTimeParts(new Date('2026-03-10T05:00:00Z'), 'Not/AZone')).toEqual({ localHour: 5, localDay: '2026-03-10' });
  });
});

describe('countWords', () => {
  it('counts words ignoring HTML tags', () => {
    expect(countWords('<p>Il était</p><p>une&nbsp;fois</p>')).toBe(4);
    expect(countWords(undefined)).toBe(0);
  });
});

describe('timeZoneFromRequest', () => {
  it('reads and validates the X-Timezone header', () => {
    expect(timeZoneFromRequest({ headers: { 'x-timezone': 'America/New_York' } })).toBe('America/New_York');
    expect(timeZoneFromRequest({ headers: { 'x-timezone': "'; DROP" } })).toBe('UTC');
    expect(timeZoneFromRequest({ headers: {} })).toBe('UTC');
  });
});

describe('recordWritingActivity', () => {
  const now = new Date('2026-06-01T06:15:00Z');

  it('creates a row with local hour/day when nothing recent exists', async () => {
    const db = makeDb();
    await recordWritingActivity(db, { userId: 'u', storyId: 's', chapterId: 'c', words: 12, timeZone: 'Europe/Paris', now });
    const where = db.writingActivity.findFirst.mock.calls[0][0].where;
    expect(where.at.gte.getTime()).toBe(now.getTime() - WRITING_ACTIVITY_WINDOW_MS);
    expect(db.writingActivity.create).toHaveBeenCalledWith({
      data: { userId: 'u', storyId: 's', chapterId: 'c', at: now, words: 12, localHour: 8, localDay: '2026-06-01' },
    });
  });

  it('updates the last row inside the 10-minute window instead of inserting', async () => {
    const db = makeDb({ id: 'w1' });
    await recordWritingActivity(db, { userId: 'u', storyId: 's', words: 40, now });
    expect(db.writingActivity.create).not.toHaveBeenCalled();
    expect(db.writingActivity.update).toHaveBeenCalledWith({
      where: { id: 'w1' }, data: { at: now, words: 40, localHour: 6, localDay: '2026-06-01' },
    });
  });

  it('never throws when the database fails', async () => {
    const db = makeDb();
    db.writingActivity.findFirst.mockRejectedValue(new Error('down'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(recordWritingActivity(db, { userId: 'u', storyId: 's' })).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

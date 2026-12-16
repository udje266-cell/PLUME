import { describe, expect, it } from 'vitest';
import { announcementPatch, chaptersBeforeAnnouncementWhere, isLiveAnnouncement, publicAnnouncement, TEASER_MAX } from './chapterAnnouncements';

describe('announcementPatch', () => {
  it('ignore les champs absents ou mal types', () => {
    expect(announcementPatch({})).toEqual({});
    expect(announcementPatch({ announced: 'oui', hideTitle: 1, teaser: 3 })).toEqual({});
    expect(announcementPatch(null)).toEqual({});
  });

  it('nettoie et coupe l accroche', () => {
    expect(announcementPatch({ teaser: '  <b>Une</b>\n nuit  ' }).teaser).toBe('Une nuit');
    expect(announcementPatch({ teaser: '   ' }).teaser).toBeNull();
    expect(announcementPatch({ teaser: null }).teaser).toBeNull();
    expect(Array.from(announcementPatch({ teaser: 'é'.repeat(400) }).teaser as string)).toHaveLength(TEASER_MAX);
  });

  it('garde les booleens', () => {
    expect(announcementPatch({ announced: true, hideTitle: false })).toEqual({ announced: true, hideTitle: false });
  });
});

describe('isLiveAnnouncement', () => {
  const now = Date.UTC(2026, 11, 15, 12);
  const future = new Date(now + 3600_000);
  it('exige une annonce, une date future et un chapitre non publie', () => {
    expect(isLiveAnnouncement({ isPublished: false, announced: true, scheduledAt: future }, now)).toBe(true);
    expect(isLiveAnnouncement({ isPublished: true, announced: true, scheduledAt: future }, now)).toBe(false);
    expect(isLiveAnnouncement({ isPublished: false, announced: false, scheduledAt: future }, now)).toBe(false);
    expect(isLiveAnnouncement({ isPublished: false, announced: true, scheduledAt: null }, now)).toBe(false);
    expect(isLiveAnnouncement({ isPublished: false, announced: true, scheduledAt: new Date(now - 1) }, now)).toBe(false);
  });
});

describe('publicAnnouncement', () => {
  const ch = {
    id: 'c1', storyId: 's1', title: 'La porte', order: 12, isPublished: false,
    scheduledAt: new Date('2026-12-19T20:00:00Z'), announced: true, teaser: 'Cette nuit-là', hideTitle: false,
  };
  it('donne le titre et l accroche', () => {
    expect(publicAnnouncement(ch, { number: 12, waiting: 38, reminded: true })).toEqual({
      chapterId: 'c1', storyId: 's1', number: 12, title: 'La porte', teaser: 'Cette nuit-là',
      scheduledAt: '2026-12-19T20:00:00.000Z', waiting: 38, reminded: true,
    });
  });
  it('cache le titre mystere', () => {
    expect(publicAnnouncement({ ...ch, hideTitle: true }, { number: 12, waiting: 0, reminded: false }).title).toBeNull();
  });
});

describe('chaptersBeforeAnnouncementWhere', () => {
  it('compte les chapitres publies et ceux programmes avant celui-ci', () => {
    const now = new Date('2026-12-16T18:00:00Z');
    expect(chaptersBeforeAnnouncementWhere({ storyId: 's1', order: 11 }, now)).toEqual({
      storyId: 's1',
      order: { lt: 11 },
      OR: [{ isPublished: true }, { scheduledAt: { gt: now } }],
    });
  });
});

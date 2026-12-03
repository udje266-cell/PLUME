import { describe, expect, it, vi } from 'vitest';
import {
  bearerMatches, cloudinaryPublicId, cloudinarySignature, isAllowedAudioUrl, parseCompletePayload,
  pickPremiumAudio, planJobs, premiumContentHash, premiumParagraphs, registerPremiumAudioRoutes, type JobCandidate,
} from './premiumAudio';

const TOKEN = 'abcdefghijklmnop0123';
const URL_OK = 'https://res.cloudinary.com/demo/video/upload/v1/plume/premium-audio/c1_ryan_fr.mp3';

describe('premiumParagraphs / hash', () => {
  it('splits like the reader and decodes entities', () => {
    expect(premiumParagraphs('<p>Un &amp; deux</p><p>Trois</p>')).toEqual(['Un & deux', 'Trois']);
    expect(premiumParagraphs('A\n\nB')).toEqual(['A', 'B']);
  });
  it('hash changes when text changes', () => {
    expect(premiumContentHash(['a'])).not.toBe(premiumContentHash(['b']));
    expect(premiumContentHash(['a'])).toBe(premiumContentHash(['a']));
  });
});

describe('bearerMatches', () => {
  it('accepts the exact token only', () => {
    expect(bearerMatches(`Bearer ${TOKEN}`, TOKEN)).toBe(true);
    expect(bearerMatches(`Bearer ${TOKEN}x`, TOKEN)).toBe(false);
    expect(bearerMatches(TOKEN, TOKEN)).toBe(false);
  });
  it('refuses when the server token is missing or too short', () => {
    expect(bearerMatches('Bearer x', undefined)).toBe(false);
    expect(bearerMatches('Bearer short', 'short')).toBe(false);
  });
});

describe('isAllowedAudioUrl', () => {
  it('only accepts our Cloudinary cloud', () => {
    expect(isAllowedAudioUrl(URL_OK, 'demo', false)).toBe(true);
    expect(isAllowedAudioUrl(URL_OK, 'other', false)).toBe(false);
    expect(isAllowedAudioUrl('https://evil.com/demo/video/upload/a.mp3', 'demo', false)).toBe(false);
    expect(isAllowedAudioUrl('http://res.cloudinary.com/demo/video/upload/a.mp3', 'demo', false)).toBe(false);
  });
  it('accepts local dev urls only when allowed', () => {
    const local = 'http://localhost:3000/premium-audio-local/a.mp3';
    expect(isAllowedAudioUrl(local, 'demo', true)).toBe(true);
    expect(isAllowedAudioUrl(local, 'demo', false)).toBe(false);
  });
});

describe('cloudinary helpers', () => {
  it('extracts public id', () => {
    expect(cloudinaryPublicId(URL_OK)).toBe('plume/premium-audio/c1_ryan_fr');
  });
  it('signs sorted params', () => {
    expect(cloudinarySignature({ timestamp: 1, public_id: 'x' }, 's')).toBe(cloudinarySignature({ public_id: 'x', timestamp: 1 }, 's'));
  });
});

describe('parseCompletePayload', () => {
  const base = { chapterId: 'c1', voice: 'ryan', lang: 'fr', contentHash: 'abcdef0123', url: URL_OK, durationSec: 10, paragraphOffsets: [0, 4.5] };
  it('accepts a valid payload', () => {
    expect(typeof parseCompletePayload(base, 'demo', false)).toBe('object');
  });
  it('rejects bad voice, url and decreasing offsets', () => {
    expect(parseCompletePayload({ ...base, voice: 'bob' }, 'demo', false)).toBe('voice invalide');
    expect(parseCompletePayload({ ...base, url: 'https://x.com/a.mp3' }, 'demo', false)).toBe('url refusee');
    expect(parseCompletePayload({ ...base, paragraphOffsets: [3, 1] }, 'demo', false)).toBe('paragraphOffsets invalide');
  });
});

describe('planJobs', () => {
  const cand = (id: string, reads: number, pub: number, existing: Record<string, string> = {}): JobCandidate => ({
    chapterId: id, lang: 'fr', contentHash: 'h', paragraphs: ['x'], recentReads: reads, publishedAt: pub, existing,
  });
  it('prioritises recent reads then publication date and skips up-to-date chapters', () => {
    const done = { ryan: 'h', aiden: 'h', serena: 'h', chatterbox_f: 'h' };
    const jobs = planJobs([cand('a', 0, 5), cand('b', 3, 1), cand('c', 0, 9), cand('d', 9, 9, done)], 10);
    expect(jobs.map((j) => j.chapterId)).toEqual(['b', 'c', 'a']);
  });
  it('lists only stale voices', () => {
    const jobs = planJobs([cand('a', 0, 0, { ryan: 'h', aiden: 'old' })], 5);
    expect(jobs[0].voices).toEqual(['aiden', 'serena', 'chatterbox_f']);
  });
});

describe('planJobs with reader requests', () => {
  const cand = (id: string, reads: number, requested?: Record<string, number>): JobCandidate => ({
    chapterId: id, lang: 'fr', contentHash: 'h', paragraphs: ['x'], recentReads: reads, publishedAt: 0, existing: {}, requested,
  });
  it('serves requested (chapter, voice) first, oldest request first, requested voice in front', () => {
    const jobs = planJobs([cand('popular', 50), cand('late', 0, { serena: 200 }), cand('early', 0, { aiden: 100 })], 10);
    expect(jobs.map((j) => j.chapterId)).toEqual(['early', 'late', 'popular']);
    expect(jobs[0].voices[0]).toBe('aiden');
    expect(jobs[1].voices).toEqual(['serena', 'ryan', 'aiden', 'chatterbox_f']);
  });
  it('ignores a request whose voice is already up to date', () => {
    const c = { ...cand('done', 0, { ryan: 1 }), existing: { ryan: 'h' } };
    const jobs = planJobs([cand('popular', 5), c], 10);
    expect(jobs[0].chapterId).toBe('popular');
  });
});

describe('pickPremiumAudio', () => {
  const audios = [{ voice: 'serena' }, { voice: 'aiden' }];
  it('returns the chosen voice or null', () => {
    expect(pickPremiumAudio(audios, 'serena')?.voice).toBe('serena');
    expect(pickPremiumAudio(audios, 'ryan')).toBeNull();
  });
  it('auto picks the best available voice in preference order', () => {
    expect(pickPremiumAudio(audios, 'auto')?.voice).toBe('aiden');
    expect(pickPremiumAudio([], 'auto')).toBeNull();
  });
});

describe('POST /api/chapters/:id/premium-audio/request', () => {
  type Handler = (req: any, res: any) => Promise<void>;
  const setup = (chapter: any, serverVoicesEnabled = true) => {
    const routes: Record<string, Handler> = {};
    const app = {
      get: (path: string, ...h: any[]) => { routes[`GET ${path}`] = h[h.length - 1]; },
      post: (path: string, ...h: any[]) => { routes[`POST ${path}`] = h[h.length - 1]; },
    };
    const upsert = vi.fn().mockResolvedValue({});
    const prisma = { chapter: { findUnique: vi.fn().mockResolvedValue(chapter) }, premiumAudioRequest: { upsert } };
    registerPremiumAudioRoutes(app, { prisma, requireAuth: () => undefined, isAdminUser: () => false, createRateLimiter: () => () => undefined, serverVoicesEnabled });
    return { handler: routes['POST /api/chapters/:id/premium-audio/request'], get: routes['GET /api/chapters/:id/premium-audio'], upsert, prisma };
  };
  const res = () => { const r: any = {}; r.status = vi.fn(() => r); r.json = vi.fn(() => r); return r; };
  const published = { id: 'c1', content: '<p>x</p>', isPublished: true, story: { authorId: 'au', status: 'PUBLIE', language: 'fr' } };

  it('records the request for a readable chapter', async () => {
    const { handler, upsert } = setup(published);
    const r = res();
    await handler({ params: { id: 'c1' }, body: { voice: 'ryan' }, user: { id: 'u1' } }, r);
    expect(r.json).toHaveBeenCalledWith({ ok: true });
    expect(upsert.mock.calls[0][0].where).toEqual({ chapterId_voice_lang: { chapterId: 'c1', voice: 'ryan', lang: 'fr' } });
  });
  it('rejects an unknown voice', async () => {
    const { handler, upsert } = setup(published);
    const r = res();
    await handler({ params: { id: 'c1' }, body: { voice: 'auto' }, user: { id: 'u1' } }, r);
    expect(r.status).toHaveBeenCalledWith(400);
    expect(upsert).not.toHaveBeenCalled();
  });
  it('hides a draft chapter from other readers', async () => {
    const { handler, upsert } = setup({ ...published, isPublished: false });
    const r = res();
    await handler({ params: { id: 'c1' }, body: { voice: 'ryan' }, user: { id: 'u1' } }, r);
    expect(r.status).toHaveBeenCalledWith(404);
    expect(upsert).not.toHaveBeenCalled();
  });
  it('is locked (503 disabled) while SERVER_VOICES_ENABLED is off', async () => {
    const { handler, upsert } = setup(published, false);
    const r = res();
    await handler({ params: { id: 'c1' }, body: { voice: 'ryan' }, user: { id: 'u1' } }, r);
    expect(r.status).toHaveBeenCalledWith(503);
    expect(r.json).toHaveBeenCalledWith(expect.objectContaining({ disabled: true }));
    expect(upsert).not.toHaveBeenCalled();
  });
  it('serves no premium audio while locked, even on a direct call', async () => {
    const { get, prisma } = setup(published, false);
    const r = res();
    await get({ params: { id: 'c1' }, query: { voice: 'ryan' }, user: { id: 'u1' } }, r);
    expect(r.json).toHaveBeenCalledWith({ available: false, disabled: true });
    expect(prisma.chapter.findUnique).not.toHaveBeenCalled();
  });
});

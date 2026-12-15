import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createServerInstance } from './server';
import { prisma } from './src/server/prisma';

// Mock the prisma client exported by src/server/prisma.ts
vi.mock('./src/server/prisma', () => {
  return {
    prisma: {
      user: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        findMany: vi.fn(),
      },
      $transaction: vi.fn(),
      $queryRaw: vi.fn(),
      friendship: {
        findMany: vi.fn(),
        deleteMany: vi.fn(),
      },
      story: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      storyLike: {
        upsert: vi.fn(),
        delete: vi.fn(),
      },
      storyRating: {
        upsert: vi.fn(),
        aggregate: vi.fn(),
        findUnique: vi.fn(),
      },
      readingGroup: {
        create: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      groupMessage: {
        create: vi.fn(),
        findMany: vi.fn(),
      },
      blockedUser: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        upsert: vi.fn(),
      },
      follow: {
        deleteMany: vi.fn(),
        findUnique: vi.fn(),
        upsert: vi.fn(),
      },
      report: {
        upsert: vi.fn(),
        count: vi.fn(),
      },
      readingProgress: { findMany: vi.fn(), upsert: vi.fn() },
      readingHistory: {
        findFirst: vi.fn(),
        create: vi.fn(),
      },
      chapter: {
        update: vi.fn(),
        findUnique: vi.fn(),
      },
      chapterView: {
        createMany: vi.fn(),
      },
      tome: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      otp: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        deleteMany: vi.fn(),
      },
    },
  };
});

describe('API Integration Tests (Express routes)', () => {
  let app: any;
  const JWT_SECRET = process.env.JWT_SECRET || 'plume_secret_dev_change_later';

  beforeAll(async () => {
    // Build the server instance (Vite is bypassed in test mode)
    const instance = await createServerInstance();
    app = instance.app;
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /api/stories', () => {
    it('should return 200 and a list of serialized stories', async () => {
      const mockStories = [
        {
          id: 'story-1',
          title: 'L\'Archipel Céleste',
          description: 'Un voyage au-dessus des nuages',
          tags: '["aventure", "fantasy"]',
          status: 'PUBLIE',
          ageRating: 'ALL',
          authorId: 'user-author-id',
          author: {
            id: 'user-author-id',
            username: 'AuteurPlume',
            role: 'AUTEUR',
            gender: 'HOMME',
            createdAt: new Date('2026-01-01'),
          },
          chapters: [],
          likes: [],
          favorites: [],
        },
      ];

      vi.mocked(prisma.story.findMany).mockResolvedValue(mockStories as any);

      const res = await request(app)
        .get('/api/stories')
        .expect(200);

      expect(res.body).toBeInstanceOf(Array);
      expect(res.body.length).toBe(1);

      const story = res.body[0];
      expect(story.title).toBe('L\'Archipel Céleste');
      expect(story.status).toBe('Publié'); // Mapped status
      expect(story.ageRating).toBe('all'); // Mapped ageRating
      expect(story.tags).toEqual(['aventure', 'fantasy']); // Parsed tags JSON
      expect(story.authorName).toBe('AuteurPlume');
      // Rétrocompatibilité tomes : une œuvre sans tome renvoie un tableau vide
      // (jamais undefined) → lecture plate identique à avant.
      expect(story.tomes).toEqual([]);
    });
  });

  describe('Tomes (volumes optionnels)', () => {
    const authorId = 'tome-author';
    const authorUser = {
      id: authorId, email: 'a@ex.com', username: 'auteur', role: 'Auteur',
      gender: 'HOMME', createdAt: new Date('2026-01-01'), followers: [], following: [], blockedUsers: [],
    };
    const token = jwt.sign({ userId: authorId }, JWT_SECRET, { expiresIn: '1h' });

    it('crée un tome (auteur), ordre calculé côté serveur', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(authorUser as any);
      vi.mocked(prisma.story.findUnique).mockResolvedValue({ authorId } as any);
      vi.mocked(prisma.tome.findFirst).mockResolvedValue({ order: 2 } as any); // dernier tome
      vi.mocked(prisma.tome.create).mockResolvedValue({ id: 'tome-3', storyId: 'story-1', title: 'Tome 3', description: '', order: 3 } as any);

      const res = await request(app)
        .post('/api/stories/story-1/tomes')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'Tome 3' })
        .expect(201);

      expect(res.body.title).toBe('Tome 3');
      expect(res.body.order).toBe(3);
      // L'ordre est bien max+1, jamais celui fourni par le client.
      expect(vi.mocked(prisma.tome.create).mock.calls[0][0].data.order).toBe(3);
    });

    it('refuse la création d\'un tome par un tiers (403)', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(authorUser as any);
      vi.mocked(prisma.story.findUnique).mockResolvedValue({ authorId: 'quelqu-un-dautre' } as any);

      await request(app)
        .post('/api/stories/story-1/tomes')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'Tome pirate' })
        .expect(403);
      expect(vi.mocked(prisma.tome.create)).not.toHaveBeenCalled();
    });

    it('refuse un titre de tome vide (400)', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(authorUser as any);
      vi.mocked(prisma.story.findUnique).mockResolvedValue({ authorId } as any);

      await request(app)
        .post('/api/stories/story-1/tomes')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '   ' })
        .expect(400);
    });

    it('supprime un tome sans supprimer ses chapitres (SetNull)', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(authorUser as any);
      vi.mocked(prisma.tome.findUnique).mockResolvedValue({ id: 'tome-1', story: { authorId } } as any);
      vi.mocked(prisma.tome.delete).mockResolvedValue({ id: 'tome-1' } as any);

      await request(app)
        .delete('/api/tomes/tome-1')
        .set('Authorization', `Bearer ${token}`)
        .expect(204);
      // Seul le tome est supprimé ; aucune suppression de chapitre déclenchée.
      expect(vi.mocked(prisma.tome.delete)).toHaveBeenCalledWith({ where: { id: 'tome-1' } });
    });
  });

  describe('Story mass-assignment protection (H2)', () => {
    const authorId = 'author-1';
    const authorUser = {
      id: authorId,
      email: 'author@example.com',
      username: 'author',
      role: 'Auteur',
      gender: 'HOMME',
      createdAt: new Date('2026-01-01'),
      followers: [],
      following: [],
      blockedUsers: [],
    };
    const token = jwt.sign({ userId: authorId }, JWT_SECRET, { expiresIn: '1h' });

    const serializableStory = {
      id: 'story-x',
      title: 'T',
      tags: '[]',
      status: 'BROUILLON',
      ageRating: 'ALL',
      authorId,
      author: authorUser,
      chapters: [],
      likes: [],
      favorites: [],
    };

    it('POST /api/stories ignores client-supplied views/reads/rating/isFlagged', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(authorUser as any);
      vi.mocked(prisma.story.create).mockResolvedValue(serializableStory as any);

      await request(app)
        .post('/api/stories')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'T', views: 9999, reads: 9999, rating: 5, isFlagged: true })
        .expect(201);

      const data = vi.mocked(prisma.story.create).mock.calls[0][0].data as any;
      expect(data.views).toBeUndefined();
      expect(data.reads).toBeUndefined();
      expect(data.rating).toBeUndefined();
      expect(data.isFlagged).toBeUndefined();
      expect(data.authorId).toBe(authorId); // author forced from token
    });

    it('PUT /api/stories/:id does not let a non-admin author unflag or fake stats', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(authorUser as any);
      vi.mocked(prisma.story.findUnique).mockResolvedValue({ id: 'story-x', authorId, isFlagged: true } as any);
      vi.mocked(prisma.story.update).mockResolvedValue(serializableStory as any);

      await request(app)
        .put('/api/stories/story-x')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'T2', views: 9999, reads: 9999, rating: 5, isFlagged: false })
        .expect(200);

      const data = vi.mocked(prisma.story.update).mock.calls[0][0].data as any;
      expect(data.views).toBeUndefined();
      expect(data.reads).toBeUndefined();
      expect(data.rating).toBeUndefined();
      expect(data.isFlagged).toBeUndefined(); // moderation flag reserved to admins
      expect(data.flagReason).toBeUndefined();
    });
  });

  describe('Draft visibility (M1)', () => {
    it('GET /api/stories only lists published stories for anonymous visitors', async () => {
      vi.mocked(prisma.story.findMany).mockResolvedValue([] as any);

      await request(app).get('/api/stories').expect(200);

      const args = vi.mocked(prisma.story.findMany).mock.calls[0][0] as any;
      expect(args.where).toEqual({ status: 'PUBLIE' });
    });
  });

  describe('Opt-in pagination (LOW)', () => {
    it('applies take/skip only when a limit is provided', async () => {
      vi.mocked(prisma.story.findMany).mockResolvedValue([] as any);

      await request(app).get('/api/stories').expect(200);
      const noPage = vi.mocked(prisma.story.findMany).mock.calls[0][0] as any;
      // Sans limite explicite, le serveur borne la liste (STORIES_LIST_MAX, 300 par defaut).
      expect(noPage.take).toBe(300);
      expect(noPage.skip).toBeUndefined();

      vi.mocked(prisma.story.findMany).mockClear();
      await request(app).get('/api/stories?limit=2&page=3').expect(200);
      const paged = vi.mocked(prisma.story.findMany).mock.calls[0][0] as any;
      expect(paged.take).toBe(2);
      expect(paged.skip).toBe(4); // (page 3 - 1) * limit 2
    });
  });

  describe('OTP enumeration & brute-force protection (M5/M6)', () => {
    beforeEach(() => {
      // Les helpers OTP appellent .catch() sur ces promesses : les mocks
      // doivent donc résoudre une promesse (sinon TypeError → 500).
      vi.mocked(prisma.otp.delete).mockResolvedValue(undefined as any);
      vi.mocked(prisma.otp.update).mockResolvedValue(undefined as any);
      vi.mocked(prisma.otp.deleteMany).mockResolvedValue(undefined as any);
      vi.mocked(prisma.otp.create).mockResolvedValue(undefined as any);
    });

    it('otp/request reset returns a generic message and creates no code for unknown emails', async () => {
      vi.mocked(prisma.user.findFirst).mockResolvedValue(null as any);

      const res = await request(app)
        .post('/api/auth/otp/request')
        .send({ email: 'nobody@example.com', reason: 'reset' })
        .expect(200);

      expect(res.body.message).toMatch(/si un compte existe/i);
      expect(vi.mocked(prisma.otp.create)).not.toHaveBeenCalled();
    });

    it('verify-otp invalidates the code after too many wrong attempts', async () => {
      vi.mocked(prisma.otp.findUnique).mockResolvedValue({
        email: 'user@example.com',
        code: '111111',
        attempts: 4, // next wrong attempt reaches the limit
        expiresAt: new Date(Date.now() + 60_000),
      } as any);
      // Incrément atomique : la base renvoie le compteur APRÈS incrément.
      vi.mocked(prisma.otp.update).mockResolvedValue({ attempts: 5 } as any);

      const res = await request(app)
        .post('/api/auth/verify-otp')
        .send({ email: 'user@example.com', code: '000000' })
        .expect(429);

      expect(res.body.error).toMatch(/trop de tentatives/i);
      expect(vi.mocked(prisma.otp.delete)).toHaveBeenCalled();
    });

    it('verify-otp returns a generic error (no oracle) on a wrong but non-final attempt', async () => {
      vi.mocked(prisma.otp.findUnique).mockResolvedValue({
        email: 'user@example.com',
        code: '111111',
        attempts: 0,
        expiresAt: new Date(Date.now() + 60_000),
      } as any);
      vi.mocked(prisma.otp.update).mockResolvedValue({ attempts: 1 } as any);

      const res = await request(app)
        .post('/api/auth/verify-otp')
        .send({ email: 'user@example.com', code: '000000' })
        .expect(400);

      expect(res.body.error).toBe('Code OTP invalide ou expiré.');
      expect(vi.mocked(prisma.otp.update)).toHaveBeenCalled();
    });
  });

  describe('Block & privacy enforcement (M2/M3)', () => {
    const me = { id: 'me', email: 'me@example.com', username: 'me', role: 'Lecteur', followers: [], following: [], blockedUsers: [] };
    const token = jwt.sign({ userId: 'me' }, JWT_SECRET, { expiresIn: '1h' });

    it('POST /api/users/:id/block removes follows (both ways) and friendship in one transaction', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(me as any);
      vi.mocked(prisma.$transaction).mockResolvedValue([{ id: 'blk' }, { count: 2 }, { count: 1 }] as any);

      const res = await request(app).post('/api/users/target-1/block').set('Authorization', `Bearer ${token}`).expect(201);

      expect(res.body.id).toBe('blk');
      expect(vi.mocked(prisma.$transaction)).toHaveBeenCalledTimes(1);
      expect(vi.mocked(prisma.follow.deleteMany)).toHaveBeenCalledWith({ where: { OR: [
        { followerId: 'me', followingId: 'target-1' }, { followerId: 'target-1', followingId: 'me' },
      ] } });
      expect(vi.mocked(prisma.friendship.deleteMany)).toHaveBeenCalledWith({ where: { OR: [
        { requesterId: 'me', receiverId: 'target-1' }, { requesterId: 'target-1', receiverId: 'me' },
      ] } });
    });

    it('POST /api/auth/logout-all bumps tokenVersion and returns a fresh valid token', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(me as any);
      vi.mocked(prisma.user.update).mockResolvedValue({ tokenVersion: 3 } as any);

      const res = await request(app).post('/api/auth/logout-all').set('Authorization', `Bearer ${token}`).expect(200);

      expect(vi.mocked(prisma.user.update)).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'me' }, data: { tokenVersion: { increment: 1 } },
      }));
      expect(res.body.success).toBe(true);
      const decoded = jwt.verify(res.body.token, JWT_SECRET) as any;
      expect(decoded).toMatchObject({ userId: 'me', tv: 3 });
    });

    it('POST /api/auth/logout-all requires authentication', async () => {
      await request(app).post('/api/auth/logout-all').expect(401);
    });

    it('POST /api/groups/:id/members refuses non-friends with a clear code', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(me as any);
      vi.mocked(prisma.readingGroup.findUnique).mockResolvedValue({ id: 'g1', creatorId: 'me', members: [{ id: 'me' }] } as any);
      vi.mocked(prisma.friendship.findMany).mockResolvedValue([{ requesterId: 'me', receiverId: 'friend' }] as any);
      vi.mocked(prisma.blockedUser.findMany).mockResolvedValue([] as any);
      vi.mocked(prisma.user.findMany).mockResolvedValue([] as any);

      const res = await request(app).post('/api/groups/g1/members').set('Authorization', `Bearer ${token}`)
        .send({ memberIds: ['friend', 'stranger'] });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('CLUB_ADD_NOT_FRIEND');
      expect(res.body.rejected).toEqual(['stranger']);
      expect(vi.mocked(prisma.readingGroup.update)).not.toHaveBeenCalled();
    });

    it('POST /api/users/:id/follow is refused when a block exists', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(me as any); // requireAuth + target
      vi.mocked(prisma.blockedUser.findFirst).mockResolvedValue({ id: 'b1' } as any);

      const res = await request(app)
        .post('/api/users/target-1/follow')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);

      expect(res.body.error).toMatch(/blocage/i);
      expect(vi.mocked(prisma.follow.upsert)).not.toHaveBeenCalled();
    });

    it('POST /api/users/:id/follow is refused when target disabled new followers', async () => {
      vi.mocked(prisma.user.findUnique)
        .mockResolvedValueOnce(me as any) // requireAuth
        .mockResolvedValueOnce({ whoCanFollow: 'none' } as any); // target lookup

      const res = await request(app)
        .post('/api/users/target-1/follow')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);

      expect(res.body.error).toMatch(/abonn/i);
      expect(vi.mocked(prisma.follow.upsert)).not.toHaveBeenCalled();
    });
  });

  describe('Report abuse protection (M4)', () => {
    const token = jwt.sign({ userId: 'me' }, JWT_SECRET, { expiresIn: '1h' });

    it('rejects self-reporting', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 'me', role: 'Lecteur' } as any);

      const res = await request(app)
        .post('/api/users/me/report')
        .set('Authorization', `Bearer ${token}`)
        .expect(400);

      expect(res.body.error).toMatch(/vous-même/i);
    });

    it('does not flag an account below the report threshold', async () => {
      vi.mocked(prisma.user.findUnique)
        .mockResolvedValueOnce({ id: 'me', role: 'Lecteur' } as any) // requireAuth
        .mockResolvedValueOnce({ id: 'target', isFlagged: false } as any); // target lookup
      vi.mocked(prisma.report.upsert).mockResolvedValue({} as any);
      vi.mocked(prisma.report.count).mockResolvedValue(1 as any);

      const res = await request(app)
        .post('/api/users/target/report')
        .set('Authorization', `Bearer ${token}`)
        .send({ reason: 'spam' })
        .expect(200);

      expect(res.body.isFlagged).toBe(false);
      expect(res.body.reportCount).toBe(1);
      expect(vi.mocked(prisma.user.update)).not.toHaveBeenCalled();
    });
  });

  describe('Read-count inflation protection (M7)', () => {
    const token = jwt.sign({ userId: 'me' }, JWT_SECRET, { expiresIn: '1h' });

    it('does not increment counters for a recent repeated read', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 'me', role: 'Lecteur' } as any);
      vi.mocked(prisma.readingHistory.findFirst).mockResolvedValue({ id: 'recent' } as any);
      // La route n'enregistre une lecture que sur un recit publie.
      vi.mocked(prisma.story.findUnique).mockResolvedValue({ id: 'story-1', authorId: 'other', status: 'PUBLIE' } as any);
      vi.mocked(prisma.readingHistory.create).mockResolvedValue({ id: 'h1' } as any);

      await request(app)
        .post('/api/stories/story-1/read')
        .set('Authorization', `Bearer ${token}`)
        .expect(201);

      expect(vi.mocked(prisma.story.update)).not.toHaveBeenCalled();
    });

    const readChapter = async (firstTime: boolean) => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 'me', role: 'Lecteur' } as any);
      vi.mocked(prisma.story.findUnique).mockResolvedValue({ id: 'story-1', authorId: 'other', status: 'PUBLIE' } as any);
      vi.mocked(prisma.chapter.findUnique).mockResolvedValue({ storyId: 'story-1', isPublished: true } as any);
      vi.mocked(prisma.readingHistory.findFirst).mockResolvedValue(null as any);
      vi.mocked(prisma.readingHistory.create).mockResolvedValue({ id: 'h1' } as any);
      vi.mocked(prisma.chapterView.createMany).mockResolvedValue({ count: firstTime ? 1 : 0 } as any);
      vi.mocked(prisma.story.update).mockResolvedValue({} as any);
      vi.mocked(prisma.chapter.update).mockResolvedValue({} as any);
      await request(app)
        .post('/api/stories/story-1/read')
        .set('Authorization', `Bearer ${token}`)
        .send({ chapterId: 'chap-3' })
        .expect(201);
    };

    it('counts one read per reader for each chapter opened for the first time', async () => {
      await readChapter(true);
      expect(vi.mocked(prisma.chapterView.createMany)).toHaveBeenCalledWith({
        data: [{ userId: 'me', storyId: 'story-1', chapterId: 'chap-3' }],
        skipDuplicates: true,
      });
      expect(vi.mocked(prisma.story.update)).toHaveBeenCalledWith({ where: { id: 'story-1' }, data: { reads: { increment: 1 } } });
    });

    it('does not count again a chapter the reader already opened', async () => {
      await readChapter(false);
      expect(vi.mocked(prisma.story.update)).not.toHaveBeenCalled();
    });
  });

  describe('Anonymous publication', () => {
    const anonymousStory = {
      id: 'story-anon',
      title: 'Lettres sans nom',
      description: '',
      tags: '[]',
      status: 'PUBLIE',
      ageRating: 'ALL',
      isAnonymous: true,
      authorId: 'secret-author',
      author: { id: 'secret-author', username: 'VraiNom', avatar: 'https://x/a.png', role: 'AUTEUR', createdAt: new Date('2026-01-01') },
      chapters: [],
      likes: [],
      favorites: [],
    };

    it("never reveals the author of an anonymous story to visitors", async () => {
      vi.mocked(prisma.story.findMany).mockResolvedValue([anonymousStory] as any);
      const res = await request(app).get('/api/stories').expect(200);
      const story = res.body[0];
      expect(story.isAnonymous).toBe(true);
      expect(story.authorName).toBe('Anonyme');
      expect(JSON.stringify(story)).not.toContain('secret-author');
      expect(JSON.stringify(story)).not.toContain('VraiNom');
    });
  });

  describe('Server-authoritative certification (H1)', () => {
    const token = jwt.sign({ userId: 'me' }, JWT_SECRET, { expiresIn: '1h' });

    it('ignores a client-sent isVerified on profile update for non-admins', async () => {
      const meUser = {
        id: 'me',
        email: 'me@example.com',
        username: 'me',
        role: 'Lecteur',
        isVerified: false,
        followers: [],
        following: [],
        blockedUsers: [],
      };
      vi.mocked(prisma.user.findUnique).mockResolvedValue(meUser as any);
      vi.mocked(prisma.user.update).mockResolvedValue(meUser as any);

      const res = await request(app)
        .put('/api/users/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ bio: 'hello', isVerified: true })
        .expect(200);

      // The client cannot grant itself the badge; a reader stays unverified.
      expect(res.body.isVerified).toBe(false);
      const updateData = vi.mocked(prisma.user.update).mock.calls[0][0].data as any;
      expect(updateData.isVerified).toBeUndefined();
    });
  });

  describe('Story rating (real average)', () => {
    const token = jwt.sign({ userId: 'me' }, JWT_SECRET, { expiresIn: '1h' });

    beforeEach(() => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 'me', role: 'Lecteur' } as any);
    });

    it('rejects an out-of-range rating', async () => {
      const res = await request(app)
        .post('/api/stories/s1/rate')
        .set('Authorization', `Bearer ${token}`)
        .send({ value: 6 })
        .expect(400);
      expect(res.body.error).toMatch(/1 et 5/);
    });

    it('upserts the rating and returns the recomputed average', async () => {
      vi.mocked(prisma.story.findUnique).mockResolvedValue({ id: 's1', status: 'PUBLIE', authorId: 'un-autre-auteur' } as any);
      vi.mocked(prisma.storyRating.upsert).mockResolvedValue({} as any);
      vi.mocked(prisma.storyRating.aggregate).mockResolvedValue({ _avg: { value: 4.5 }, _count: 2 } as any);
      vi.mocked(prisma.story.update).mockResolvedValue({} as any);

      const res = await request(app)
        .post('/api/stories/s1/rate')
        .set('Authorization', `Bearer ${token}`)
        .send({ value: 4 })
        .expect(200);

      expect(res.body.rating).toBe(4.5);
      expect(res.body.count).toBe(2);
      expect(res.body.myRating).toBe(4);
      const upd = vi.mocked(prisma.story.update).mock.calls[0][0].data as any;
      expect(upd.rating).toBe(4.5);
    });
  });

  describe('Reading groups', () => {
    const token = jwt.sign({ userId: 'me' }, JWT_SECRET, { expiresIn: '1h' });

    beforeEach(() => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 'me', role: 'Lecteur' } as any);
    });

    it('rejects group creation without a name', async () => {
      const res = await request(app)
        .post('/api/groups')
        .set('Authorization', `Bearer ${token}`)
        .send({ description: 'x' })
        .expect(400);
      expect(res.body.error).toMatch(/nom/i);
    });

    it('refuses posting a group message for a non-member', async () => {
      vi.mocked(prisma.readingGroup.findUnique).mockResolvedValue({ id: 'g1', members: [{ id: 'other' }] } as any);

      const res = await request(app)
        .post('/api/groups/g1/messages')
        .set('Authorization', `Bearer ${token}`)
        .send({ content: 'hi' })
        .expect(403);
      expect(res.body.error).toMatch(/interdite/i);
    });
  });

  describe('POST /api/auth/login', () => {
    const mockPassword = 'safe-password-123';
    const mockPasswordHash = bcrypt.hashSync(mockPassword, 10);

    it('should login successfully with correct credentials', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'user@example.com',
        username: 'user1',
        passwordHash: mockPasswordHash,
        role: 'LECTEUR',
        gender: 'HOMME',
        createdAt: new Date('2026-01-01'),
        followers: [],
        following: [],
        blockedUsers: [],
      };

      vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'user@example.com', password: mockPassword })
        .expect(200);

      expect(res.body.token).toBeDefined();
      expect(res.body.user.username).toBe('user1');
      expect(res.body.user.role).toBe('Lecteur');
    });

    it('should set an httpOnly auth cookie on successful login', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'user@example.com',
        username: 'user1',
        passwordHash: mockPasswordHash,
        role: 'LECTEUR',
        gender: 'HOMME',
        createdAt: new Date('2026-01-01'),
        followers: [],
        following: [],
        blockedUsers: [],
      };

      vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'user@example.com', password: mockPassword })
        .expect(200);

      const setCookie = res.headers['set-cookie'] as unknown as string[];
      expect(setCookie).toBeDefined();
      const authCookie = setCookie.find((c) => c.startsWith('plume_token='));
      expect(authCookie).toBeDefined();
      expect(authCookie).toMatch(/HttpOnly/i);
    });

    it('should fail with 401 when password does not match', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'user@example.com',
        username: 'user1',
        passwordHash: mockPasswordHash,
        role: 'LECTEUR',
        gender: 'HOMME',
        createdAt: new Date('2026-01-01'),
        followers: [],
        following: [],
        blockedUsers: [],
      };

      vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'user@example.com', password: 'wrong-password' })
        .expect(401);

      expect(res.body.error).toBe('Identifiants incorrects');
      expect(res.body.token).toBeUndefined();
    });

    it('should fail with 400 when parameters are missing', async () => {
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'user@example.com' })
        .expect(400);

      await request(app)
        .post('/api/auth/login')
        .send({ password: 'some-password' })
        .expect(400);
    });
  });

  describe('GET /api/me/achievement-stats', () => {
    it('refuse les visiteurs anonymes', async () => {
      await request(app).get('/api/me/achievement-stats').expect(401);
    });
    it('renvoie les stats reelles agregees de l utilisateur connecte', async () => {
      const mockUser = { id: 'user-stats', username: 'stats', email: 's@example.com', role: 'AUTEUR', createdAt: new Date('2026-01-01') };
      vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);
      vi.mocked((prisma as any).$queryRaw)
        .mockResolvedValueOnce([{ followersCount: 3n, commentsReceived: 1n, reactorsCount: 0n, storiesWithCover: 0n, storiesWithSummary: 1n }])
        .mockResolvedValueOnce([{ morningSessions: 1n, nightSessions: 0n, concurrentStories: 1n }])
        .mockResolvedValueOnce([{ d: '2026-03-01' }, { d: '2026-03-02' }]);
      const token = jwt.sign({ userId: mockUser.id }, JWT_SECRET, { expiresIn: '1h' });
      const res = await request(app).get('/api/me/achievement-stats?tz=Europe/Paris').set('Authorization', `Bearer ${token}`).expect(200);
      expect(res.body).toMatchObject({ followersCount: 3, commentsReceived: 1, storiesWithSummary: 1, morningSessions: 1, writingDays: 2, longestWritingStreak: 2 });
      const call = vi.mocked((prisma as any).$queryRaw).mock.calls[1][0];
      expect(call.values).toContain('Europe/Paris');
      expect(call.values).toContain('user-stats');
    });
  });

  describe('GET /api/auth/me', () => {
    it('should reject requests without authorization token with 401', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .expect(401);

      expect(res.body.error).toBe('Non connecté');
    });

    it('should return user info when valid authorization header is present', async () => {
      const mockUser = {
        id: 'user-authenticated',
        email: 'auth-user@example.com',
        username: 'authuser',
        role: 'LECTEUR',
        gender: 'HOMME',
        createdAt: new Date('2026-01-01'),
        followers: [],
        following: [],
        blockedUsers: [],
      };

      // Mock user lookup inside the requireAuth middleware and the endpoint
      vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);

      // Create a valid jwt token
      const token = jwt.sign({ userId: mockUser.id }, JWT_SECRET, { expiresIn: '1h' });

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.username).toBe('authuser');
      expect(res.body.email).toBe('auth-user@example.com');
      expect(res.body.role).toBe('Lecteur');
    });

    it('should authenticate via the httpOnly cookie (no Authorization header)', async () => {
      const mockUser = {
        id: 'user-authenticated',
        email: 'auth-user@example.com',
        username: 'authuser',
        role: 'LECTEUR',
        gender: 'HOMME',
        createdAt: new Date('2026-01-01'),
        followers: [],
        following: [],
        blockedUsers: [],
      };

      vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);
      const token = jwt.sign({ userId: mockUser.id }, JWT_SECRET, { expiresIn: '1h' });

      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `plume_token=${token}`)
        .expect(200);

      expect(res.body.username).toBe('authuser');
    });

    it('should return 401 for expired or malformed token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid-token-string')
        .expect(401);

      expect(res.body.error).toBe('Session invalide');
    });
  });

  // Flux exact de l'APK : pas de cookie cross-origin → l'app s'authentifie
  // uniquement avec le token Bearer renvoyé par /login. On verrouille ce
  // round-trip pour éviter toute régression de connexion en natif.
  describe('Auth round-trip natif (APK : login → Bearer → /auth/me)', () => {
    const password = 'safe-password-123';
    const passwordHash = bcrypt.hashSync(password, 10);
    const mockUser = {
      id: 'native-user',
      email: 'native@example.com',
      username: 'nativeuser',
      passwordHash,
      role: 'AUTEUR',
      gender: 'FEMME',
      createdAt: new Date('2026-01-01'),
      followers: [],
      following: [],
      blockedUsers: [],
    };

    it('le token renvoyé par /login authentifie ensuite /auth/me (Bearer)', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);

      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: mockUser.email, password })
        .expect(200);

      const token = login.body.token;
      expect(token).toBeTruthy();

      const me = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(me.body.id).toBe(mockUser.id);
      expect(me.body.username).toBe('nativeuser');
    });

    it('/auth/me renvoie 401 (pas 200 nul) si le compte du token n’existe plus', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(null as any);
      const token = jwt.sign({ userId: 'ghost' }, JWT_SECRET, { expiresIn: '1h' });

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('/auth/me renvoie 401 sans aucun token', async () => {
      const res = await request(app).get('/api/auth/me').expect(401);
      expect(res.body.error).toBe('Non connecté');
    });
  });
  describe('Lecture en direct', () => {
    const token = jwt.sign({ userId: 'viewer' }, JWT_SECRET, { expiresIn: '1h' });
    const get = (query: string) => request(app).get(`/api/live-reading${query}`).set('Authorization', `Bearer ${token}`);
    beforeEach(() => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 'viewer', role: 'Lecteur' } as any);
      vi.mocked(prisma.readingProgress.findMany).mockResolvedValue([]);
    });
    it('refuse les visiteurs anonymes', async () => {
      await request(app).get('/api/live-reading?storyId=s').expect(401);
    });
    it('refuse les filtres absents ou ambigus', async () => {
      await get('').expect(400);
      await get('?storyId=s&userId=u').expect(400);
      expect(prisma.readingProgress.findMany).not.toHaveBeenCalled();
    });
    it('refuse un groupe dont le visiteur ne fait pas partie', async () => {
      vi.mocked(prisma.readingGroup.findUnique).mockResolvedValue({ storyId: 's', members: [{ id: 'other' }] } as any);
      await get('?groupId=g').expect(403);
      expect(prisma.readingProgress.findMany).not.toHaveBeenCalled();
    });
    it('borne le groupe aux membres et à son récit, sans cache de données privées', async () => {
      vi.mocked(prisma.readingGroup.findUnique).mockResolvedValue({ storyId: 's', members: [{ id: 'viewer' }, { id: 'reader' }] } as any);
      const response = await get('?groupId=g').expect(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(prisma.readingProgress.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ storyId: 's', userId: { in: ['viewer', 'reader'] },
          chapter: { isPublished: true }, story: { status: 'PUBLIE' },
          user: { isBanned: false, OR: [{ id: 'viewer' }, { showBooksRead: true, privateProfile: false,
            blockedBy: { none: { blockerId: 'viewer' } }, blockedUsers: { none: { blockedId: 'viewer' } } }] },
        }), distinct: ['userId'], take: 100,
      }));
    });
  });

});

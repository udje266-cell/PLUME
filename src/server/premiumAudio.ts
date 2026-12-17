/**
 * Voix « premium » pre-generees (Qwen3-TTS / Chatterbox sur GPU Kaggle,
 * stockage Cloudinary). Ce module contient :
 *  - les regles pures (empreinte du texte, validation des URL/payloads,
 *    comparaison du jeton machine a temps constant, priorisation des jobs) ;
 *  - l'enregistrement des routes Express.
 */
import { createHash, timingSafeEqual } from 'crypto';
import { contentToParagraphs } from '../utils/chapterParagraphs';

export const PREMIUM_VOICES = ['ryan', 'aiden', 'serena', 'chatterbox_f'] as const;
export type PremiumVoiceId = typeof PREMIUM_VOICES[number];
export const PREMIUM_LANGS = ['fr', 'en'] as const;
export type PremiumLang = typeof PREMIUM_LANGS[number];
/** Langues que le generateur Kaggle traite en ce moment (francais seulement). */
export const GENERATED_LANGS: readonly PremiumLang[] = ['fr'];
/** Voix que le generateur Kaggle produit en ce moment, dans cet ordre (Rani puis Ryan). */
export const GENERATED_VOICES: readonly PremiumVoiceId[] = ['chatterbox_f', 'ryan'];

export const MAX_JOBS_LIMIT = 20;
const CANDIDATE_SCAN = 2000;
const RECENT_READS_DAYS = 30;
const MAX_OFFSETS = 5000;
const MAX_DURATION_SEC = 6 * 3600;
export const LOCAL_AUDIO_ROUTE = '/premium-audio-local';

export function isPremiumVoice(v: unknown): v is PremiumVoiceId {
  return typeof v === 'string' && (PREMIUM_VOICES as readonly string[]).includes(v);
}
export function isPremiumLang(v: unknown): v is PremiumLang {
  return typeof v === 'string' && (PREMIUM_LANGS as readonly string[]).includes(v);
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
function decodeEntities(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m);
}

/** Paragraphes lus, EXACTEMENT comme le lecteur (meme decoupage, meme ordre). */
export function premiumParagraphs(content: string): string[] {
  return contentToParagraphs(content || '').map((p) => decodeEntities(p.text).replace(/\s+/g, ' ').trim());
}

/** Empreinte du texte lu : change des qu'un paragraphe change. */
export function premiumContentHash(paragraphs: string[]): string {
  return createHash('sha256').update(JSON.stringify(paragraphs)).digest('hex').slice(0, 32);
}

/** Compare l'en-tete Authorization a `Bearer <token>` a temps constant. */
export function bearerMatches(header: unknown, token: string | undefined): boolean {
  if (!token || token.length < 16 || typeof header !== 'string') return false;
  const m = /^Bearer\s+(.+)$/.exec(header.trim());
  if (!m) return false;
  const a = createHash('sha256').update(m[1]).digest();
  const b = createHash('sha256').update(token).digest();
  return timingSafeEqual(a, b);
}

/** URL acceptee : https://res.cloudinary.com/<cloud>/video/upload/... (ou locale en dev). */
export function isAllowedAudioUrl(url: unknown, cloudName: string | undefined, allowLocal: boolean): boolean {
  if (typeof url !== 'string' || url.length > 1000) return false;
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (allowLocal && /^(localhost|127\.0\.0\.1)$/.test(u.hostname) && u.pathname.startsWith(`${LOCAL_AUDIO_ROUTE}/`)) return true;
  if (!cloudName) return false;
  return u.protocol === 'https:' && u.hostname === 'res.cloudinary.com'
    && u.pathname.startsWith(`/${cloudName}/video/upload/`);
}

/** public_id Cloudinary d'une URL de livraison (sans version ni extension). */
export function cloudinaryPublicId(url: string): string | null {
  const m = /\/video\/upload\/(?:v\d+\/)?(.+)\.[a-z0-9]+$/i.exec(new URL(url).pathname);
  return m ? decodeURIComponent(m[1]) : null;
}

/** Signature Cloudinary (parametres tries, puis secret, SHA-1). */
export function cloudinarySignature(params: Record<string, string | number>, secret: string): string {
  const base = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  return createHash('sha1').update(base + secret).digest('hex');
}

export interface CompletePayload {
  chapterId: string; voice: PremiumVoiceId; lang: PremiumLang; contentHash: string;
  url: string; durationSec: number; paragraphOffsets: number[];
}

/** Valide le corps de POST /complete ; renvoie un message d'erreur ou le payload. */
export function parseCompletePayload(body: any, cloudName: string | undefined, allowLocal: boolean): CompletePayload | string {
  if (!body || typeof body !== 'object') return 'Corps invalide';
  const { chapterId, voice, lang, contentHash, url, durationSec, paragraphOffsets } = body;
  if (typeof chapterId !== 'string' || !chapterId || chapterId.length > 64) return 'chapterId invalide';
  if (!isPremiumVoice(voice)) return 'voice invalide';
  if (!isPremiumLang(lang)) return 'lang invalide';
  if (typeof contentHash !== 'string' || !/^[a-f0-9]{8,64}$/.test(contentHash)) return 'contentHash invalide';
  if (!isAllowedAudioUrl(url, cloudName, allowLocal)) return 'url refusee';
  const d = Number(durationSec);
  if (!Number.isFinite(d) || d <= 0 || d > MAX_DURATION_SEC) return 'durationSec invalide';
  if (!Array.isArray(paragraphOffsets) || paragraphOffsets.length === 0 || paragraphOffsets.length > MAX_OFFSETS) return 'paragraphOffsets invalide';
  const offs = paragraphOffsets.map(Number);
  for (let i = 0; i < offs.length; i++) {
    if (!Number.isFinite(offs[i]) || offs[i] < 0 || offs[i] > d || (i > 0 && offs[i] < offs[i - 1])) return 'paragraphOffsets invalide';
  }
  return { chapterId, voice, lang, contentHash, url, durationSec: d, paragraphOffsets: offs };
}

export interface JobCandidate {
  chapterId: string; lang: PremiumLang; contentHash: string; paragraphs: string[];
  recentReads: number; publishedAt: number; existing: Record<string, string>; // voice -> hash
  /** Demandes de lecteurs en attente : voix -> date de premiere demande (ms). */
  requested?: Record<string, number>;
}

/** Plus ancienne demande en attente parmi les voix encore a generer (Infinity si aucune). */
function oldestRequest(c: JobCandidate, voices: string[]): number {
  const times = voices.map((v) => c.requested?.[v]).filter((t): t is number => typeof t === 'number');
  return times.length ? Math.min(...times) : Infinity;
}

/**
 * Voix a (re)generer puis tri : d'abord les (chapitre, voix) DEMANDES par des
 * lecteurs (plus ancienne demande d'abord, voix demandees en tete), puis
 * lectures recentes desc, puis publication recente.
 */
export function planJobs(cands: JobCandidate[], limit: number, voices: readonly string[] = GENERATED_VOICES) {
  return cands
    .map((c) => {
      const stale = voices.filter((v) => c.existing[v] !== c.contentHash);
      const asked = stale.filter((v) => c.requested?.[v] !== undefined);
      return { ...c, voices: [...asked, ...stale.filter((v) => !asked.includes(v))], requestedAt: oldestRequest(c, asked) };
    })
    .filter((c) => c.voices.length > 0 && c.paragraphs.length > 0)
    .sort((a, b) => (a.requestedAt - b.requestedAt) || (b.recentReads - a.recentReads) || (b.publishedAt - a.publishedAt))
    .slice(0, limit)
    .map(({ chapterId, lang, contentHash, paragraphs, voices }) => ({ chapterId, lang, contentHash, paragraphs, voices }));
}

/**
 * Audio a servir : la voix demandee, ou pour « auto » la meilleure voix
 * disponible (ordre de PREMIUM_VOICES). `audios` sont deja a jour du texte.
 */
export function pickPremiumAudio<A extends { voice: string }>(audios: A[], voice: string): A | null {
  if (voice !== 'auto') return audios.find((a) => a.voice === voice) ?? null;
  for (const v of PREMIUM_VOICES) {
    const hit = audios.find((a) => a.voice === v);
    if (hit) return hit;
  }
  return null;
}

/** Plafond de destinataires d'une annonce « version audio disponible ». */
export const AUDIO_NOTIFY_MAX = 5000;

/**
 * Lecteurs concernes par la version audio d'un chapitre : ceux qui ont lu un
 * chapitre du livre, ont une progression dessus, l'ont en favori ou dans
 * « En cours » / « A lire plus tard ». Sans l'auteur, sans doublon.
 */
export async function chapterAudioRecipients(prisma: any, storyId: string, authorId: string | null | undefined): Promise<string[]> {
  const pick = { select: { userId: true }, distinct: ['userId'], take: AUDIO_NOTIFY_MAX };
  const lists = await Promise.all([
    prisma.chapterRead.findMany({ where: { storyId }, ...pick }),
    prisma.readingProgress.findMany({ where: { storyId }, ...pick }),
    prisma.favorite.findMany({ where: { storyId }, ...pick }),
    prisma.readingListEntry.findMany({ where: { storyId, list: { in: ['currently', 'later'] } }, ...pick }),
  ]);
  const ids = new Set<string>();
  for (const rows of lists) for (const r of rows as { userId: string }[]) if (r.userId && r.userId !== authorId) ids.add(r.userId);
  return [...ids].slice(0, AUDIO_NOTIFY_MAX);
}

interface Deps {
  prisma: any;
  requireAuth: any;
  isAdminUser: (u: any) => boolean;
  createRateLimiter: (o: { windowMs: number; max: number; message?: string }) => any;
  /** SERVER_VOICES_ENABLED : sans `true`, routes lecteur verrouillees. */
  serverVoicesEnabled?: boolean;
  /**
   * Premier audio premium d'un chapitre dans cette langue (aucun avant) :
   * le serveur previent les lecteurs du livre. Jamais appele sous cadenas.
   */
  onFirstChapterAudio?: (chapterId: string, lang: PremiumLang) => Promise<void>;
}

async function destroyCloudinary(url: string): Promise<void> {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME;
  const key = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;
  if (!cloud || !key || !secret || !url.startsWith('https://res.cloudinary.com/')) return;
  const publicId = cloudinaryPublicId(url);
  if (!publicId) return;
  const timestamp = Math.floor(Date.now() / 1000);
  // Tous les parametres sont signes sauf file, api_key et resource_type.
  const signature = cloudinarySignature({ invalidate: 'true', public_id: publicId, timestamp }, secret);
  const form = new URLSearchParams({ public_id: publicId, timestamp: String(timestamp), api_key: key, signature, invalidate: 'true' });
  try {
    const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/video/destroy`, { method: 'POST', body: form });
    if (!r.ok) console.warn('[premium-audio] suppression Cloudinary', r.status);
  } catch (e: any) {
    console.warn('[premium-audio] suppression Cloudinary', e?.message || e);
  }
}

export function registerPremiumAudioRoutes(app: any, deps: Deps) {
  const { prisma, requireAuth, isAdminUser, createRateLimiter } = deps;
  // Cadenas (SERVER_VOICES_ENABLED) : aucun audio premium servi aux lecteurs.
  const voicesEnabled = deps.serverVoicesEnabled === true;
  const allowLocal = process.env.NODE_ENV !== 'production' && process.env.PREMIUM_AUDIO_ALLOW_LOCAL === '1';
  const machineLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 60, message: 'Trop de requetes.' });
  const publicLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 120, message: 'Trop de requetes audio.' });

  const requireMachine = (req: any, res: any, next: any) => {
    if (!bearerMatches(req.headers.authorization, process.env.PREMIUM_AUDIO_TOKEN)) {
      return res.status(401).json({ error: 'Non autorise' });
    }
    next();
  };

  const requestLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 20, message: 'Trop de demandes de narration.' });
  // Chapitres deja annonces par CE processus : deux voix livrees en meme temps
  // ne declenchent qu'une notification.
  const announced = new Set<string>();

  /** Chapitre lisible par cet utilisateur (memes regles que la lecture), sinon null. */
  const readableChapter = async (id: string, user: any) => {
    const chapter = await prisma.chapter.findUnique({
      where: { id },
      select: { id: true, content: true, isPublished: true, story: { select: { authorId: true, status: true, language: true } } },
    });
    if (!chapter) return null;
    const isAuthor = chapter.story.authorId === user.id || isAdminUser(user);
    return (chapter.isPublished && chapter.story.status === 'PUBLIE') || isAuthor ? chapter : null;
  };

  // Route MACHINE (generateur hors ligne, jeton PREMIUM_AUDIO_TOKEN) : reste
  // accessible meme sous cadenas ; l'application ne l'appelle jamais.
  app.get('/api/premium-audio/jobs', machineLimiter, requireMachine, async (req: any, res: any) => {
    try {
      const limit = Math.min(MAX_JOBS_LIMIT, Math.max(1, Number.parseInt(String(req.query.limit ?? '5'), 10) || 5));
      const pending = await prisma.premiumAudioRequest.findMany({
        select: { chapterId: true, voice: true, lang: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take: CANDIDATE_SCAN,
      });
      const select = { id: true, content: true, publishedAt: true, createdAt: true, story: { select: { language: true } },
        premiumAudios: { select: { voice: true, lang: true, contentHash: true } } };
      const published = { isPublished: true, story: { status: 'PUBLIE', language: { in: [...GENERATED_LANGS] } } };
      const requestedIds = [...new Set(pending.map((r: any) => r.chapterId))];
      const [askedChapters, recentChapters] = await Promise.all([
        requestedIds.length ? prisma.chapter.findMany({ where: { ...published, id: { in: requestedIds } }, select }) : [],
        prisma.chapter.findMany({ where: published, select, orderBy: { publishedAt: 'desc' }, take: CANDIDATE_SCAN }),
      ]);
      const chapters = [...askedChapters, ...recentChapters.filter((c: any) => !requestedIds.includes(c.id))];
      const since = new Date(Date.now() - RECENT_READS_DAYS * 86400000);
      const reads = chapters.length ? await prisma.chapterRead.groupBy({
        by: ['chapterId'], where: { chapterId: { in: chapters.map((c: any) => c.id) }, createdAt: { gte: since } }, _count: { _all: true },
      }) : [];
      const readMap = new Map<string, number>(reads.map((r: any) => [r.chapterId, r._count._all]));
      const cands: JobCandidate[] = chapters.map((c: any) => {
        const lang = c.story.language as PremiumLang;
        const paragraphs = premiumParagraphs(c.content);
        const existing: Record<string, string> = {};
        for (const a of c.premiumAudios) if (a.lang === lang) existing[a.voice] = a.contentHash;
        const requested: Record<string, number> = {};
        for (const r of pending) if (r.chapterId === c.id && r.lang === lang) requested[r.voice] = r.createdAt.getTime();
        return { chapterId: c.id, lang, contentHash: premiumContentHash(paragraphs), paragraphs,
          recentReads: readMap.get(c.id) || 0, publishedAt: (c.publishedAt || c.createdAt).getTime(), existing, requested };
      });
      res.json({ jobs: planJobs(cands, limit) });
    } catch (e: any) {
      console.error('[premium-audio/jobs]', e?.message || e);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  app.post('/api/premium-audio/complete', machineLimiter, requireMachine, async (req: any, res: any) => {
    try {
      const p = parseCompletePayload(req.body, process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME, allowLocal);
      if (typeof p === 'string') return res.status(400).json({ error: p });
      const chapter = await prisma.chapter.findUnique({ where: { id: p.chapterId }, select: { content: true } });
      if (!chapter) return res.status(404).json({ error: 'Chapitre introuvable' });
      const paragraphs = premiumParagraphs(chapter.content);
      if (premiumContentHash(paragraphs) !== p.contentHash) {
        // Le chapitre a change pendant la generation : audio deja obsolete.
        await destroyCloudinary(p.url);
        return res.status(409).json({ error: 'Contenu modifie depuis la generation' });
      }
      if (p.paragraphOffsets.length !== paragraphs.length) return res.status(400).json({ error: 'Nombre de paragraphes incoherent' });
      const key = { chapterId_voice_lang: { chapterId: p.chapterId, voice: p.voice, lang: p.lang } };
      const old = await prisma.premiumAudio.findUnique({ where: key, select: { url: true } });
      // Aucune voix encore pour ce chapitre dans cette langue : c'est la sortie
      // de sa version audio. Les voix suivantes (ou une regeneration apres
      // correction du texte) ne renotifient pas.
      const firstForChapter = voicesEnabled && !!deps.onFirstChapterAudio
        && (await prisma.premiumAudio.count({ where: { chapterId: p.chapterId, lang: p.lang } })) === 0;
      const data = { contentHash: p.contentHash, url: p.url, durationSec: p.durationSec, paragraphOffsets: p.paragraphOffsets, createdAt: new Date() };
      await prisma.premiumAudio.upsert({ where: key, create: { chapterId: p.chapterId, voice: p.voice, lang: p.lang, ...data }, update: data });
      await prisma.premiumAudioRequest.deleteMany({ where: { chapterId: p.chapterId, voice: p.voice, lang: p.lang } });
      if (old && old.url !== p.url) await destroyCloudinary(old.url);
      res.json({ ok: true });
      const announceKey = `${p.chapterId}:${p.lang}`;
      if (firstForChapter && !announced.has(announceKey)) {
        announced.add(announceKey);
        deps.onFirstChapterAudio!(p.chapterId, p.lang)
          .catch((e: any) => console.warn('[premium-audio] notification lecteurs', e?.message || e));
      }
    } catch (e: any) {
      console.error('[premium-audio/complete]', e?.message || e);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  app.get('/api/chapters/:id/premium-audio', publicLimiter, requireAuth, async (req: any, res: any) => {
    if (!voicesEnabled) return res.json({ available: false, disabled: true });
    try {
      const voice = String(req.query.voice || '');
      if (voice !== 'auto' && !isPremiumVoice(voice)) return res.status(400).json({ error: 'Voix inconnue' });
      const chapter = await readableChapter(String(req.params.id), req.user);
      if (!chapter) return res.status(404).json({ error: 'Chapitre introuvable' });
      const lang = chapter.story.language;
      if (!isPremiumLang(lang)) return res.json({ available: false });
      const hash = premiumContentHash(premiumParagraphs(chapter.content));
      const audios: any[] = await prisma.premiumAudio.findMany({ where: { chapterId: chapter.id, lang, contentHash: hash } });
      const audio = pickPremiumAudio(audios, voice);
      if (!audio) return res.json({ available: false });
      res.json({ available: true, voice: audio.voice, url: audio.url, paragraphOffsets: audio.paragraphOffsets, durationSec: audio.durationSec });
    } catch (e: any) {
      console.error('[premium-audio]', e?.message || e);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Un lecteur veut ce narrateur pour ce chapitre : la generation passe en tete de file.
  app.post('/api/chapters/:id/premium-audio/request', requestLimiter, requireAuth, async (req: any, res: any) => {
    if (!voicesEnabled) return res.status(503).json({ error: 'Narrateurs premium désactivés pour le moment.', unavailable: true, disabled: true });
    try {
      const voice = req.body?.voice;
      if (!isPremiumVoice(voice)) return res.status(400).json({ error: 'Voix inconnue' });
      const chapter = await readableChapter(String(req.params.id), req.user);
      if (!chapter) return res.status(404).json({ error: 'Chapitre introuvable' });
      const lang = chapter.story.language;
      if (!isPremiumLang(lang)) return res.status(400).json({ error: 'Langue non couverte' });
      const key = { chapterId_voice_lang: { chapterId: chapter.id, voice, lang } };
      await prisma.premiumAudioRequest.upsert({
        where: key,
        create: { chapterId: chapter.id, voice, lang, count: 1 },
        update: { count: { increment: 1 }, lastRequestedAt: new Date() },
      });
      res.json({ ok: true });
    } catch (e: any) {
      console.error('[premium-audio/request]', e?.message || e);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });
}

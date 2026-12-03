/**
 * Stockage Postgres du cache TTS (table TtsAudio, bytea) et du compteur
 * mensuel (TtsUsage). Taille totale plafonnee : au-dela, on evince les
 * passages les moins recemment ecoutes (Neon gratuit = 0,5 Go).
 */
import type { PrismaClient } from '@prisma/client';
import type { TtsStore } from './googleTts';

export const DEFAULT_TTS_CACHE_MAX_MB = 200;
const EVICT_CHECK_EVERY = 20; // verifie la taille toutes les N ecritures
const EVICT_BATCH = 200;
const TOUCH_AFTER_MS = 24 * 60 * 60 * 1000;

export function parseCacheMaxBytes(v: unknown): number {
  const n = Number(v);
  const mb = Number.isFinite(n) && n > 0 ? n : DEFAULT_TTS_CACHE_MAX_MB;
  return Math.floor(mb * 1024 * 1024);
}

export function createPrismaTtsStore(prisma: PrismaClient, maxBytes: number): TtsStore & { evictIfNeeded(): Promise<number> } {
  let writes = 0;

  const evictIfNeeded = async (): Promise<number> => {
    let removed = 0;
    for (let guard = 0; guard < 50; guard++) {
      const agg = await prisma.ttsAudio.aggregate({ _sum: { bytes: true } });
      if ((agg._sum.bytes ?? 0) <= maxBytes) break;
      const oldest = await prisma.ttsAudio.findMany({ select: { key: true }, orderBy: { lastUsedAt: 'asc' }, take: EVICT_BATCH });
      if (!oldest.length) break;
      const r = await prisma.ttsAudio.deleteMany({ where: { key: { in: oldest.map((o) => o.key) } } });
      removed += r.count;
    }
    return removed;
  };

  return {
    async getAudio(key) {
      const row = await prisma.ttsAudio.findUnique({ where: { key }, select: { audio: true, lastUsedAt: true } });
      if (!row) return null;
      if (Date.now() - row.lastUsedAt.getTime() > TOUCH_AFTER_MS) {
        prisma.ttsAudio.update({ where: { key }, data: { lastUsedAt: new Date() } }).catch(() => { /* non bloquant */ });
      }
      return Buffer.from(row.audio);
    },
    async putAudio(key, voice, audio) {
      await prisma.ttsAudio.upsert({
        where: { key },
        create: { key, voice, bytes: audio.length, audio },
        update: { lastUsedAt: new Date() },
      });
      writes += 1;
      if (writes % EVICT_CHECK_EVERY === 0 || audio.length > maxBytes / 100) {
        evictIfNeeded().catch((e) => console.error('[TTS] eviction', e));
      }
    },
    async getMonthlyChars(provider, month) {
      const row = await prisma.ttsUsage.findUnique({ where: { provider_month: { provider, month } } });
      return row?.chars ?? 0;
    },
    async addMonthlyChars(provider, month, chars) {
      await prisma.ttsUsage.upsert({
        where: { provider_month: { provider, month } },
        create: { provider, month, chars },
        update: { chars: { increment: chars } },
      });
    },
    evictIfNeeded,
  };
}

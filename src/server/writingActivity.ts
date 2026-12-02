import { normalizeTimeZone } from './achievementStats';

/**
 * Journal d'activite d'ecriture : une ligne par (auteur, chapitre ou oeuvre)
 * et par tranche de 10 minutes ; au-dela, la derniere ligne est rafraichie
 * (words/at). Ne leve jamais : un echec est seulement journalise.
 */
export const WRITING_ACTIVITY_WINDOW_MS = 10 * 60 * 1000;

/** Heure (0-23) et jour YYYY-MM-DD de `date` dans le fuseau `timeZone`. */
export function localTimeParts(date: Date, timeZone: string): { localHour: number; localDay: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: normalizeTimeZone(timeZone),
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { localHour: Number(get('hour')) % 24, localDay: `${get('year')}-${get('month')}-${get('day')}` };
}

/** Nombre de mots d'un texte (balises HTML retirees). */
export function countWords(html: unknown): number {
  if (typeof html !== 'string' || !html) return 0;
  const text = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ');
  return text.split(/\s+/).filter(Boolean).length;
}

export interface WritingActivityInput {
  userId: string;
  storyId: string;
  chapterId?: string | null;
  words?: number;
  timeZone?: unknown;
  now?: Date;
}

interface WritingActivityRow { id: string }
export interface WritingActivityDb {
  writingActivity: {
    findFirst(args: unknown): Promise<WritingActivityRow | null>;
    update(args: unknown): Promise<unknown>;
    create(args: unknown): Promise<unknown>;
  };
}

export async function recordWritingActivity(db: WritingActivityDb, input: WritingActivityInput): Promise<void> {
  try {
    const now = input.now ?? new Date();
    const { localHour, localDay } = localTimeParts(now, normalizeTimeZone(input.timeZone));
    const words = Math.max(0, Math.floor(Number(input.words) || 0));
    const chapterId = input.chapterId ?? null;
    const recent = await db.writingActivity.findFirst({
      where: {
        userId: input.userId,
        storyId: input.storyId,
        chapterId,
        at: { gte: new Date(now.getTime() - WRITING_ACTIVITY_WINDOW_MS) },
      },
      orderBy: { at: 'desc' },
      select: { id: true },
    });
    if (recent) {
      await db.writingActivity.update({ where: { id: recent.id }, data: { at: now, words, localHour, localDay } });
      return;
    }
    await db.writingActivity.create({
      data: { userId: input.userId, storyId: input.storyId, chapterId, at: now, words, localHour, localDay },
    });
  } catch (error) {
    console.error('[WRITING_ACTIVITY]', error);
  }
}

/** Fuseau envoye par le client (en-tete X-Timezone), valide, sinon UTC. */
export function timeZoneFromRequest(req: { headers?: Record<string, unknown> }): string {
  return normalizeTimeZone(req.headers?.['x-timezone']);
}

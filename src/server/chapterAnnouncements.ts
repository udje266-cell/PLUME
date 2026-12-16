/**
 * Annonce d'un chapitre programme : l'auteur coche « Annoncer ce chapitre »,
 * ajoute une phrase d'accroche facultative et peut cacher le titre. Les
 * lecteurs voient alors un compte a rebours et peuvent demander a etre
 * prevenus a la sortie.
 */

export const TEASER_MAX = 150;

export interface AnnouncementPatch {
  announced?: boolean;
  teaser?: string | null;
  hideTitle?: boolean;
}

/**
 * Champs d'annonce envoyes par le client, nettoyes. Absents = inchanges.
 * Accroche : texte brut, une seule ligne, 150 caracteres au plus ; vide = null.
 */
export function announcementPatch(body: unknown): AnnouncementPatch {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const out: AnnouncementPatch = {};
  if (typeof b.announced === 'boolean') out.announced = b.announced;
  if (typeof b.hideTitle === 'boolean') out.hideTitle = b.hideTitle;
  if (b.teaser === null) out.teaser = null;
  else if (typeof b.teaser === 'string') {
    const clean = b.teaser.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    out.teaser = clean ? Array.from(clean).slice(0, TEASER_MAX).join('') : null;
  }
  return out;
}

export interface AnnounceableChapter {
  id: string;
  storyId: string;
  title: string;
  order: number;
  isPublished: boolean;
  scheduledAt: Date | string | null;
  announced: boolean;
  teaser: string | null;
  hideTitle: boolean;
}

/** Vrai si le chapitre doit s'afficher comme annonce aux lecteurs maintenant. */
export function isLiveAnnouncement(ch: Pick<AnnounceableChapter, 'isPublished' | 'scheduledAt' | 'announced'>, now = Date.now()): boolean {
  if (ch.isPublished || !ch.announced || !ch.scheduledAt) return false;
  const t = new Date(ch.scheduledAt).getTime();
  return Number.isFinite(t) && t > now;
}

/**
 * Filtre Prisma des chapitres qui precedent une annonce dans la numerotation
 * vue par les lecteurs : ceux deja publies et ceux deja programmes pour plus
 * tard (sinon chaque chapitre programme prend le numero du suivant du dernier
 * publie). Les simples brouillons sans date ne comptent pas.
 */
export function chaptersBeforeAnnouncementWhere(
  ch: Pick<AnnounceableChapter, 'storyId' | 'order'>,
  now: Date = new Date(),
) {
  return {
    storyId: ch.storyId,
    order: { lt: ch.order },
    OR: [{ isPublished: true }, { scheduledAt: { gt: now } }],
  };
}

export interface PublicAnnouncement {
  chapterId: string;
  storyId: string;
  /** Numero du chapitre parmi ceux du recit (publies + programmes avant lui + celui-ci). */
  number: number;
  /** null quand l'auteur a choisi le titre mystere. */
  title: string | null;
  teaser: string | null;
  scheduledAt: string;
  waiting: number;
  reminded: boolean;
}

/** Ce que voit un lecteur : jamais le texte du chapitre, ni le titre s'il est cache. */
export function publicAnnouncement(
  ch: AnnounceableChapter,
  extra: { number: number; waiting: number; reminded: boolean },
): PublicAnnouncement {
  return {
    chapterId: ch.id,
    storyId: ch.storyId,
    number: extra.number,
    title: ch.hideTitle ? null : ch.title,
    teaser: ch.teaser || null,
    scheduledAt: new Date(ch.scheduledAt as Date | string).toISOString(),
    waiting: extra.waiting,
    reminded: extra.reminded,
  };
}

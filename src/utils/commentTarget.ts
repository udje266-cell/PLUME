/**
 * Notification de commentaire → chapitre et commentaire concernés.
 * Sert au panneau de notifications (nom du chapitre) et au clic / tap sur un
 * push (ouvrir directement le chapitre avec le commentaire, prêt à répondre).
 */
import type { AppNotification, Story } from '../types';

export interface CommentTarget {
  storyId: string;
  chapterId: string;
  commentId: string;
  paragraphIndex?: number | null;
}

/** Cible exploitable si la notification porte récit + chapitre + commentaire. */
export function commentTargetFrom(
  n: { storyId?: unknown; chapterId?: unknown; commentId?: unknown; paragraphIndex?: unknown } | null | undefined,
): CommentTarget | null {
  if (!n) return null;
  const { storyId, chapterId, commentId } = n;
  if (typeof storyId !== 'string' || !storyId) return null;
  if (typeof chapterId !== 'string' || !chapterId) return null;
  if (typeof commentId !== 'string' || !commentId) return null;
  const raw = typeof n.paragraphIndex === 'string' ? Number(n.paragraphIndex) : n.paragraphIndex;
  const paragraphIndex = typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 ? raw : null;
  return { storyId, chapterId, commentId, paragraphIndex };
}

/**
 * Libellé du chapitre d'une notification : « Chapitre 3 · Le départ ».
 * Le numéro vient du récit chargé ; sans récit, le titre envoyé par le serveur.
 * Pas de doublon quand le titre commence déjà par « Chapitre ».
 */
export function notificationChapterLabel(
  n: Pick<AppNotification, 'storyId' | 'chapterId' | 'chapterTitle' | 'commentId'>,
  stories: Pick<Story, 'id' | 'chapters'>[],
  numberLabel: (n: number) => string,
): string | null {
  if (!n.chapterId || !n.commentId) return null;
  const story = n.storyId ? stories.find((s) => s.id === n.storyId) : undefined;
  const index = story ? story.chapters.findIndex((c) => c.id === n.chapterId) : -1;
  const title = (index >= 0 ? story!.chapters[index].title : n.chapterTitle || '').trim();
  if (index < 0) return title || null;
  const num = numberLabel(index + 1);
  if (!title || title.toLowerCase().startsWith(num.split(' ')[0].toLowerCase())) return title || num;
  return `${num} · ${title}`;
}

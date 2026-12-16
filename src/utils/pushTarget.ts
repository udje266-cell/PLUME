/**
 * Cible d'une notification push web/PWA ouverte application FERMEE.
 * Le Service Worker ouvre `/?pushChat=…` (ou pushGroup / pushStory + pushChapter
 * + pushComment + pushPara) ; l'app lit ces parametres au demarrage, les retire
 * de l'URL et rejoue l'evenement `plume:push-open` comme un clic app ouverte.
 */

export interface PushOpenDetail {
  conversationId?: string;
  groupId?: string;
  storyId?: string;
  chapterId?: string;
  commentId?: string;
  paragraphIndex?: string;
}

const KEYS = ['pushChat', 'pushGroup', 'pushStory', 'pushChapter', 'pushComment', 'pushPara', 'chat', 'group'] as const;

/** Lit la cible dans une chaine de requete (`?pushStory=…`). Null si aucune. */
export function pushTargetFromSearch(search: string): PushOpenDetail | null {
  let q: URLSearchParams;
  try { q = new URLSearchParams(search); } catch { return null; }
  const get = (k: string) => (q.get(k) || '').trim();
  // `chat` / `group` : anciens liens du Service Worker (avant cette version).
  const conversationId = get('pushChat') || get('chat');
  if (conversationId) return { conversationId };
  const groupId = get('pushGroup') || get('group');
  if (groupId) return { groupId };
  const storyId = get('pushStory');
  if (!storyId) return null;
  const detail: PushOpenDetail = { storyId };
  const chapterId = get('pushChapter');
  if (chapterId) detail.chapterId = chapterId;
  const commentId = get('pushComment');
  if (chapterId && commentId) detail.commentId = commentId;
  const para = get('pushPara');
  if (detail.commentId && /^\d+$/.test(para)) detail.paragraphIndex = para;
  return detail;
}

/** Meme URL sans les parametres de notification (pour ne pas rouvrir au rechargement). */
export function stripPushTarget(href: string): string {
  try {
    const url = new URL(href);
    KEYS.forEach((k) => url.searchParams.delete(k));
    return url.pathname + (url.search === '?' ? '' : url.search) + url.hash;
  } catch {
    return href;
  }
}

/** Notification qui vise un chapitre (nouveau chapitre) sans commentaire. */
export function chapterTargetFrom(
  d: { storyId?: unknown; chapterId?: unknown; commentId?: unknown } | null | undefined,
): { storyId: string; chapterId: string } | null {
  if (!d) return null;
  const { storyId, chapterId, commentId } = d;
  if (typeof storyId !== 'string' || !storyId) return null;
  if (typeof chapterId !== 'string' || !chapterId) return null;
  if (typeof commentId === 'string' && commentId) return null; // commentaire : autre chemin
  return { storyId, chapterId };
}

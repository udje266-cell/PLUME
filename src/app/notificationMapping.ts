import type { AppNotification } from '../types';
import i18n from '../i18n';

export type RealtimeNotificationToast = {
  id: string;
  title: string;
  message: string;
  type?: string;
};

export function mapServerNotificationType(type: string): AppNotification['type'] {
  const map: Record<string, AppNotification['type']> = {
    FOLLOW: 'follow',
    COMMENT: 'comment',
    LIKE: 'like',
    FAVORITE: 'favorite',
    FRIEND_REQUEST: 'friend',
    FRIEND_ACCEPTED: 'friend',
    MESSAGE: 'message',
    COMMENT_REPLY: 'comment',
    NEW_CHAPTER: 'comment',
    NEW_STORY: 'comment', // porte un storyId → le clic ouvre l'œuvre
    // Demande d'adhesion a un groupe : porte un groupId → le clic ouvre le
    // groupe (l'admin y approuve la demande via Reglages → Demandes en attente).
    GROUP_REQUEST: 'message',
    // Signalements reçus par les admins : œuvre (ouvre l'œuvre) / problème technique (ouvre le profil de l'auteur du rapport).
    STORY_REPORT: 'comment',
    SUPPORT_REPORT: 'follow',
  };
  return map[type] || 'follow';
}

export function mapServerNotification(n: any): AppNotification {
  const data = n.data && typeof n.data === 'object' ? n.data : {};
  return {
    id: n.id,
    type: mapServerNotificationType(n.type),
    targetUserId: n.userId,
    actorId: data.actorId || '',
    actorName: data.actorName || n.title || 'PLUME',
    actorAvatar: data.actorAvatar || '',
    title: n.title || i18n.t('app:notification.default'),
    message: n.message || '',
    params: n.params ?? undefined,
    createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : new Date().toISOString(),
    read: Boolean(n.isRead),
    storyId: data.storyId,
    storyTitle: data.storyTitle,
    chapterId: data.chapterId,
    chapterTitle: typeof data.chapterTitle === 'string' ? data.chapterTitle : undefined,
    paragraphIndex: Number.isInteger(data.paragraphIndex) ? data.paragraphIndex : undefined,
    commentId: data.commentId,
    excerpt: data.excerpt,
    conversationId: data.conversationId,
    groupId: data.groupId,
  };
}

/**
 * Fusionne la liste du serveur avec le cache local. « Lu » ne revient jamais en
 * arriere : une notification marquee lue ici reste lue, meme si le serveur n'a
 * pas encore enregistre le clic (requete en cours, perdue ou partie trop tard).
 * Renvoie aussi les ids a renvoyer au serveur pour le remettre d'accord.
 */
export function mergeNotificationReads(server: AppNotification[], local: AppNotification[]): { merged: AppNotification[]; resendIds: string[] } {
  const readLocally = new Set(local.filter((n) => n.read).map((n) => n.id));
  const resendIds: string[] = [];
  const merged = server.map((n) => {
    if (n.read || !readLocally.has(n.id)) return n;
    resendIds.push(n.id);
    return { ...n, read: true };
  });
  return { merged, resendIds };
}

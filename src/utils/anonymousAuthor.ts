/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Publication anonyme : l'auteur d'une histoire marquee `isAnonymous` n'est
 * JAMAIS expose aux autres membres (ni nom, ni photo, ni identifiant). Seuls
 * l'auteur lui-meme et l'administration voient le vrai compte. Ce module est
 * partage par le serveur (masquage) et le client (affichage « Anonyme »).
 */

export const ANONYMOUS_AUTHOR_ID = 'anonyme';

export interface AnonymityViewer {
  id?: string | null;
  isAdmin?: boolean;
}

export function isAnonymousAuthorId(id: unknown): boolean {
  return id === ANONYMOUS_AUTHOR_ID;
}

/** Vrai si l'auteur doit etre cache a ce lecteur. */
export function shouldHideAuthor(
  story: { isAnonymous?: unknown; authorId?: unknown } | null | undefined,
  viewer?: AnonymityViewer | null,
): boolean {
  if (!story || story.isAnonymous !== true) return false;
  if (viewer?.isAdmin) return false;
  return !(viewer?.id && viewer.id === story.authorId);
}

/**
 * Remplace toute trace de l'auteur par une identite neutre. A appliquer sur
 * une histoire DEJA serialisee (champs author / authorName / authorAvatar...).
 */
export function maskAnonymousAuthor<T extends Record<string, any>>(serialized: T, viewer?: AnonymityViewer | null): T {
  if (!shouldHideAuthor(serialized, viewer)) return serialized;
  return {
    ...serialized,
    authorId: ANONYMOUS_AUTHOR_ID,
    author: {
      id: ANONYMOUS_AUTHOR_ID,
      username: 'Anonyme',
      avatar: '',
      isVerified: false,
    },
    authorName: 'Anonyme',
    authorAvatar: '',
    authorVerified: false,
    isAnonymous: true,
  };
}

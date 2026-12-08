/**
 * Compteurs sociaux d'un profil. Pour un TIERS, le serveur peut tronquer les
 * listes (confidentialite) : le nombre vient alors de `followersCount`… et non
 * de la longueur de la liste (qui tombait a 0). `null` = profil prive.
 * Masquer une liste ne masque JAMAIS son nombre (comme TikTok).
 */
import type { User } from '../types';

export type SocialCountKind = 'followers' | 'following' | 'friends';

const COUNT_FIELD = { followers: 'followersCount', following: 'followingCount', friends: 'friendsCount' } as const;

function mutualCount(user: Pick<User, 'followers' | 'following'>): number {
  const followers = new Set(user.followers || []);
  return (user.following || []).filter((id) => followers.has(id)).length;
}

function listLength(user: Pick<User, 'followers' | 'following'>, kind: SocialCountKind): number {
  if (kind === 'friends') return mutualCount(user);
  return (kind === 'followers' ? user.followers : user.following)?.length ?? 0;
}

/**
 * Nombre a afficher, ou null si masque. Sur son propre profil, la liste est
 * complete et fait foi ; sinon le compteur serveur prime quand il existe.
 */
export function socialCount(user: User, kind: SocialCountKind, isOwnProfile: boolean): number | null {
  if (isOwnProfile) return listLength(user, kind);
  const served = user[COUNT_FIELD[kind]];
  if (served === null) return null;
  if (typeof served === 'number') return Math.max(served, kind === 'friends' ? 0 : listLength(user, kind));
  return listLength(user, kind);
}

/**
 * La LISTE (noms, profils) est-elle privee pour ce spectateur ? Le proprietaire
 * voit toujours tout ; un tiers suit `hiddenLists` servi par l'API, sinon les
 * reglages publics show* (false = liste privee).
 */
export function isSocialListHidden(user: User, kind: SocialCountKind, isOwnProfile: boolean): boolean {
  if (isOwnProfile) return false;
  if (user.hiddenLists) return user.hiddenLists[kind] === true;
  if (user.privateProfile === true || user.showFriends === false) return true;
  if (kind === 'followers') return user.showFollowers === false;
  if (kind === 'following') return user.showFollowing === false;
  return false;
}

/** Ajuste le compteur serveur apres un (des)abonnement optimiste. */
export function withFollowerDelta(user: User, delta: 1 | -1): Pick<User, 'followersCount'> {
  return typeof user.followersCount === 'number' ? { followersCount: Math.max(0, user.followersCount + delta) } : {};
}

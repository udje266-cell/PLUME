import type { User } from '../types';

/**
 * Reponse serveur ou annulation arrivee APRES un changement de compte : on ne
 * remplace l'utilisateur courant que s'il s'agit toujours du meme compte
 * (sinon l'ancien compte « revenait » apres deconnexion / connexion).
 */
export const sameAccount = (prev: User | null, next: User): User | null =>
  prev && prev.id === next.id ? next : prev;

export const getLocalUserEdits = (): Record<string, Partial<User>> => {
  try {
    return JSON.parse(localStorage.getItem('plume_user_edits_by_id') || '{}');
  } catch {
    return {};
  }
};

/**
 * Memorise une edition locale d'un profil. `plume_current_user` n'est reecrit
 * QUE pour le compte connecte : avant, suivre un auteur hors connexion y
 * enregistrait l'auteur, qui devenait « mon » profil au demarrage suivant.
 */
export const saveLocalUserEdit = (user: User, isCurrentUser: boolean = true) => {
  const edits = getLocalUserEdits();
  edits[user.id] = {
    ...(edits[user.id] || {}),
    ...user,
  };
  localStorage.setItem('plume_user_edits_by_id', JSON.stringify(edits));
  if (isCurrentUser) localStorage.setItem('plume_current_user', JSON.stringify(user));
};

export const mergeLocalUserEdit = (user: User, isBackendUser: boolean = false): User => {
  const edits = getLocalUserEdits();
  const hasToken = localStorage.getItem('plume_is_logged_in') === 'true';
  const shouldSkipLocalMerge = hasToken && isBackendUser;

  if (shouldSkipLocalMerge) {
    const { followers, following, favoriteGenres, ...otherEdits } = edits[user.id] || {};
    return {
      ...user,
      ...otherEdits,
    };
  }

  return {
    ...user,
    ...(edits[user.id] || {}),
    followers: (edits[user.id]?.followers as string[] | undefined) || user.followers || [],
    following: (edits[user.id]?.following as string[] | undefined) || user.following || [],
    favoriteGenres: (edits[user.id]?.favoriteGenres as string[] | undefined) || user.favoriteGenres || [],
  };
};

// Applique les éditions locales aux comptes RÉELS du backend. (Les anciens
// comptes de démonstration/testeurs ont été retirés : l'app n'affiche plus que
// de vrais utilisateurs.)
export const ensureSimulatorAccounts = (backendUsers: User[]): User[] => {
  // On filtre toute entrée invalide (null/undefined/sans id) : un seul élément
  // corrompu ferait planter les rendus qui lisent `u.role` (écran noir).
  return (Array.isArray(backendUsers) ? backendUsers : [])
    .map(u => mergeLocalUserEdit(u, true))
    .filter((u: any): u is User => !!u && !!u.id);
};

export const getLikedStoriesStorageKey = (userId: string) => `plume_liked_stories_${userId}`;
export const getFavoritesStorageKey = (userId: string) => `plume_favorites_${userId}`;

// Listes de lecture : autrefois stockées sous des clés localStorage GLOBALES,
// ce qui les faisait fuiter d'un compte à l'autre sur un même navigateur. On
// les scope désormais par utilisateur, comme les favoris/likes.
export const getCurrentlyReadingStorageKey = (userId: string) => `plume_currently_reading_${userId}`;
export const getCompletedStorageKey = (userId: string) => `plume_completed_${userId}`;
export const getReadLaterStorageKey = (userId: string) => `plume_read_later_${userId}`;
export const getReadChaptersStorageKey = (userId: string) => `plume_read_chapters_${userId}`;
export const getLastReadProgressStorageKey = (userId: string) => `plume_last_read_progress_${userId}`;
export const getActiveInterlocutorStorageKey = (userId: string) => `plume_active_interlocutor_id_${userId}`;

// Lit une valeur scopée par utilisateur. Si elle est absente mais qu'une
// ancienne clé globale existe, on migre sa valeur vers la clé par utilisateur
// puis on supprime la clé globale (évite toute fuite vers un autre compte).
export const readUserScopedValue = <T,>(perUserKey: string, legacyGlobalKey: string, fallback: T): T => {
  try {
    const scoped = localStorage.getItem(perUserKey);
    if (scoped !== null) return JSON.parse(scoped);
    const legacy = localStorage.getItem(legacyGlobalKey);
    if (legacy !== null) {
      localStorage.removeItem(legacyGlobalKey);
      return JSON.parse(legacy);
    }
  } catch (e) {
    console.error(e);
  }
  return fallback;
};

export const STORY_LIKERS_STORAGE_KEY = 'plume_story_likers_by_story';
export const COMMENT_LIKERS_STORAGE_KEY = 'plume_comment_likers_by_comment';
export const STORY_FAVORITERS_STORAGE_KEY = 'plume_story_favoriters_by_story';
export const STORY_VIEWERS_STORAGE_KEY = 'plume_story_viewers_by_story';

export const readLikeMap = (storageKey: string): Record<string, string[]> => {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) || '{}');
    if (!parsed || typeof parsed !== 'object') return {};

    return Object.entries(parsed).reduce<Record<string, string[]>>((acc, [itemId, userIds]) => {
      acc[itemId] = Array.isArray(userIds)
        ? Array.from(new Set(userIds.filter((id): id is string => typeof id === 'string')))
        : [];
      return acc;
    }, {});
  } catch {
    return {};
  }
};

export const saveLikeMap = (storageKey: string, likeMap: Record<string, string[]>) => {
  localStorage.setItem(storageKey, JSON.stringify(likeMap));
};

export const mergeLikeIds = (...lists: (string[] | undefined)[]) => {
  return Array.from(
    new Set(
      lists
        .flatMap((list) => Array.isArray(list) ? list : [])
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    )
  );
};

// Ne garde QUE les vrais identifiants d'utilisateurs : on jette les faux ids
// « legacy_* » fabriques autrefois pour combler l'absence de liste cote serveur
// (ils gonflaient le total et empechaient la fusion avec la liste reelle).
export const realIds = (ids?: string[]): string[] =>
  Array.isArray(ids) ? ids.filter((id) => typeof id === 'string' && !id.startsWith('legacy_')) : [];

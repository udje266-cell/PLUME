import { readLikeMap, mergeLikeIds, saveLikeMap, STORY_LIKERS_STORAGE_KEY, realIds, STORY_FAVORITERS_STORAGE_KEY, STORY_VIEWERS_STORAGE_KEY, COMMENT_LIKERS_STORAGE_KEY } from './userStorage';
import type { User } from '../types';
import { Story, Comment } from '../types';

export interface UseLikeNormalizersDeps {
  currentUser: User | null;
}

export function useLikeNormalizers({ currentUser }: UseLikeNormalizersDeps) {
  // Politique de fusion locale/serveur : la liste SERVEUR fait foi pour tous
  // les autres utilisateurs (un like retiré ailleurs redescend donc bien ici) ;
  // on n'y ajoute que l'action de l'UTILISATEUR COURANT si elle n'est pas
  // encore visible côté serveur (optimiste / file hors-ligne en attente). Et on
  // ne PERSISTE en local que sa propre appartenance — plus jamais la liste
  // entière, qui figeait les compteurs à leur maximum historique.
  const mergeWithOwnAction = (mapKey: string, itemId: string, serverIds: string[]): string[] => {
    const map = readLikeMap(mapKey);
    const mine = currentUser?.id && (map[itemId] || []).includes(currentUser.id) ? [currentUser.id] : [];
    const merged = mergeLikeIds(serverIds, mine);
    map[itemId] = currentUser?.id && merged.includes(currentUser.id) ? [currentUser.id] : [];
    saveLikeMap(mapKey, map);
    return merged;
  };

  const normalizeStoryLikesFromStorage = (story: Story): Story => {
    const likedBy = mergeWithOwnAction(STORY_LIKERS_STORAGE_KEY, story.id, realIds(story.likedBy));
    return {
      ...story,
      likedBy,
      likes: Math.max(likedBy.length, Array.isArray(story.likedBy) ? realIds(story.likedBy).length : (typeof story.likes === 'number' ? story.likes : 0)),
    };
  };

  const normalizeStoryFavoritesFromStorage = (story: Story): Story => {
    const favoritedBy = mergeWithOwnAction(STORY_FAVORITERS_STORAGE_KEY, story.id, realIds(story.favoritedBy));
    return {
      ...story,
      favoritedBy,
      favoritesCount: Math.max(favoritedBy.length, Array.isArray(story.favoritedBy) ? realIds(story.favoritedBy).length : (typeof story.favoritesCount === 'number' ? story.favoritesCount : 0)),
    };
  };

  const normalizeStoryViewsFromStorage = (story: Story): Story => {
    // Les vues n'ont pas de liste cote serveur (juste un entier agrege, source
    // de verite partagee). La marque locale sert uniquement a savoir si CET
    // utilisateur a deja ouvert la fiche (dedoublonnage de la vue optimiste).
    const viewedBy = mergeWithOwnAction(STORY_VIEWERS_STORAGE_KEY, story.id, realIds(story.viewedBy));
    return {
      ...story,
      viewedBy,
      views: Math.max(viewedBy.length, typeof story.views === 'number' ? story.views : 0),
    };
  };

  const normalizeCommentLikesFromStorage = (comment: Comment): Comment => {
    // Le serveur expose desormais la liste reelle des likers du commentaire
    // (comme pour les recits) : compte identique partout, et il peut REDESCENDRE
    // quand quelqu'un retire son like. Les faux ids « legacy_* » ne sont plus
    // ni fabriques ni conserves.
    const serverIds = realIds(comment.likedBy);
    const likedBy = mergeWithOwnAction(COMMENT_LIKERS_STORAGE_KEY, comment.id, serverIds);
    return {
      ...comment,
      likedBy,
      likes: Math.max(likedBy.length, Array.isArray(comment.likedBy) ? serverIds.length : (typeof comment.likes === 'number' ? comment.likes : 0)),
      likedByMe: currentUser ? likedBy.includes(currentUser.id) : false,
    };
  };

  return { normalizeStoryLikesFromStorage, normalizeStoryFavoritesFromStorage, normalizeStoryViewsFromStorage, normalizeCommentLikesFromStorage };
}

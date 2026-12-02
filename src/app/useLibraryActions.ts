import type { TFunction } from 'i18next';
import { readLikeMap, STORY_FAVORITERS_STORAGE_KEY, mergeLikeIds, realIds, saveLikeMap, getFavoritesStorageKey, STORY_LIKERS_STORAGE_KEY, getLikedStoriesStorageKey } from './userStorage';
import { Story, type User, type AppNotification } from '../types';
import { mutateServer, authHeaders } from './serverSync';
import { type ReadingStatus } from '../utils/library';
import React from 'react';
import { type UserStats } from '../utils/achievements';

export interface UseLibraryActionsDeps {
  stories: Story[];
  selectedStoryForReading: Story | null;
  currentUser: User | null;
  favorites: string[];
  setFavorites: React.Dispatch<React.SetStateAction<string[]>>;
  handleUpdateAndVerifyUserStats: (updateFn: (stats: UserStats) => void) => void;
  setStories: React.Dispatch<React.SetStateAction<Story[]>>;
  setSelectedStoryForReading: React.Dispatch<React.SetStateAction<Story | null>>;
  isAuthenticated: boolean;
  createLocalNotification: (notificationData: Omit<AppNotification, "id" | "createdAt" | "read">) => void;
  t: TFunction<"app", undefined>;
  likedStories: string[];
  setLikedStories: React.Dispatch<React.SetStateAction<string[]>>;
  setCurrentlyReading: React.Dispatch<React.SetStateAction<string[]>>;
  setReadLater: React.Dispatch<React.SetStateAction<string[]>>;
  setCompletedStories: React.Dispatch<React.SetStateAction<string[]>>;
  currentlyReading: string[];
  completedStories: string[];
  readLater: string[];
  setLastReadProgress: React.Dispatch<React.SetStateAction<{ storyId: string; chapterId: string } | null>>;
  readChapters: string[];
  setReadChapters: React.Dispatch<React.SetStateAction<string[]>>;
}

export function useLibraryActions({ stories, selectedStoryForReading, currentUser, favorites, setFavorites, handleUpdateAndVerifyUserStats, setStories, setSelectedStoryForReading, isAuthenticated, createLocalNotification, t, likedStories, setLikedStories, setCurrentlyReading, setReadLater, setCompletedStories, currentlyReading, completedStories, readLater, setLastReadProgress, readChapters, setReadChapters }: UseLibraryActionsDeps) {
  // Add / remove a story from favorites. One user = one favorite per story.
  // Le compteur public favoritesCount est calculé à partir de favoritedBy.length.
  const handleToggleFavorite = (storyId: string) => {
    const targetStory = stories.find((story) => story.id === storyId) || selectedStoryForReading;

    if (!targetStory || targetStory.id !== storyId) return;

    const favoriteMap = readLikeMap(STORY_FAVORITERS_STORAGE_KEY);
    const initialFavoritedBy = mergeLikeIds(realIds(favoriteMap[storyId]), realIds(targetStory.favoritedBy));

    const hasFavorited = initialFavoritedBy.includes(currentUser.id);
    const nextFavoritedBy = hasFavorited
      ? initialFavoritedBy.filter((id) => id !== currentUser.id)
      : [...initialFavoritedBy, currentUser.id];

    // On ne persiste en local que SA propre appartenance (cf. mergeWithOwnAction).
    favoriteMap[storyId] = hasFavorited ? [] : [currentUser.id];
    saveLikeMap(STORY_FAVORITERS_STORAGE_KEY, favoriteMap);

    const nextFavorites = hasFavorited
      ? favorites.filter((id) => id !== storyId)
      : favorites.includes(storyId)
        ? favorites
        : [...favorites, storyId];

    setFavorites(nextFavorites);
    localStorage.setItem(getFavoritesStorageKey(currentUser.id), JSON.stringify(nextFavorites));

    if (!hasFavorited) {
      handleUpdateAndVerifyUserStats(st => {
        st.favoritesAdded = st.favoritesAdded + 1;
      });
    }

    let updatedStoryForSync: Story | null = null;

    setStories((prevStories) => {
      const nextStories = prevStories.map((story) => {
        if (story.id !== storyId) return story;

        updatedStoryForSync = {
          ...story,
          favoritedBy: nextFavoritedBy,
          favoritesCount: nextFavoritedBy.length,
        };

        return updatedStoryForSync;
      });

      return nextStories;
    });

    const selectedUpdatedStory =
      selectedStoryForReading?.id === storyId
        ? {
            ...selectedStoryForReading,
            favoritedBy: nextFavoritedBy,
            favoritesCount: nextFavoritedBy.length,
          }
        : selectedStoryForReading;

    setSelectedStoryForReading(selectedUpdatedStory);

    // Synchronisation serveur via la route dédiée (like/favorite) plus bas :
    // plus de PUT du récit complet depuis le compte d'un lecteur.

    if (!hasFavorited && targetStory.authorId !== currentUser.id && !isAuthenticated) {
      createLocalNotification({
        type: 'favorite',
        targetUserId: targetStory.authorId,
        actorId: currentUser.id,
        actorName: currentUser.username,
        actorAvatar: currentUser.avatar,
        storyId: targetStory.id,
        storyTitle: targetStory.title,
        title: t('system:notifications.favoriteTitle'),
        message: t('system:notifications.favoriteMessage', { name: currentUser.username, title: targetStory.title }),
      });
    }

    // Tolérant au hors-ligne : rejoué au retour du réseau (clé = fav:<story>).
    mutateServer(hasFavorited ? 'DELETE' : 'POST', `/api/stories/${storyId}/favorite`, undefined, `fav:${storyId}`);
  };

  // Like / unlike a story. One user = one like per story.
  // Les mentions du profil de l'auteur sont calculées à partir de story.likes.
  // Donc chaque like reçu sur un livre augmente automatiquement la section « Mentions ».
  const handleToggleStoryLike = (storyId: string) => {
    if (!currentUser) return;
    const targetStory = stories.find((story) => story.id === storyId) || selectedStoryForReading;

    if (!targetStory || targetStory.id !== storyId) return;

    // L'auteur peut aimer sa propre histoire (comme sur les réseaux sociaux).

    const likeMap = readLikeMap(STORY_LIKERS_STORAGE_KEY);
    const initialLikedBy = mergeLikeIds(realIds(likeMap[storyId]), realIds(targetStory.likedBy));

    const hasLiked = initialLikedBy.includes(currentUser.id);
    const nextLikedBy = hasLiked
      ? initialLikedBy.filter((id) => id !== currentUser.id)
      : [...initialLikedBy, currentUser.id];

    // On ne persiste en local que SA propre appartenance (cf. mergeWithOwnAction).
    likeMap[storyId] = hasLiked ? [] : [currentUser.id];
    saveLikeMap(STORY_LIKERS_STORAGE_KEY, likeMap);

    const nextLikedStories = hasLiked
      ? likedStories.filter((id) => id !== storyId)
      : likedStories.includes(storyId)
        ? likedStories
        : [...likedStories, storyId];

    setLikedStories(nextLikedStories);
    localStorage.setItem(getLikedStoriesStorageKey(currentUser.id), JSON.stringify(nextLikedStories));

    let updatedStoryForSync: Story | null = null;

    setStories((prevStories) => {
      const nextStories = prevStories.map((story) => {
        if (story.id !== storyId) return story;

        updatedStoryForSync = {
          ...story,
          likedBy: nextLikedBy,
          likes: nextLikedBy.length,
        };

        return updatedStoryForSync;
      });

      return nextStories;
    });

    const selectedUpdatedStory =
      selectedStoryForReading?.id === storyId
        ? {
            ...selectedStoryForReading,
            likedBy: nextLikedBy,
            likes: nextLikedBy.length,
          }
        : selectedStoryForReading;

    setSelectedStoryForReading(selectedUpdatedStory);

    // Synchronisation serveur via la route dédiée (like/favorite) plus bas :
    // plus de PUT du récit complet depuis le compte d'un lecteur.

    if (!hasLiked && !isAuthenticated) {
      createLocalNotification({
        type: 'like',
        targetUserId: targetStory.authorId,
        actorId: currentUser.id,
        actorName: currentUser.username,
        actorAvatar: currentUser.avatar,
        storyId: targetStory.id,
        storyTitle: targetStory.title,
        title: t('system:notifications.likeTitle'),
        message: t('system:notifications.likeMessage', { name: currentUser.username, title: targetStory.title }),
      });
    }

    // Tolérant au hors-ligne : rejoué au retour du réseau (clé = like:<story>).
    mutateServer(hasLiked ? 'DELETE' : 'POST', `/api/stories/${storyId}/like`, undefined, `like:${storyId}`);
  };

  // Listes de lecture : l'état local est mis à jour immédiatement (optimiste)
  // ET poussé au serveur (idempotent, rejoué hors-ligne) pour être IDENTIQUE
  // sur tous les appareils — app native comme PWA.
  const syncReadingList = (storyId: string, list: 'currently' | 'completed' | 'later', active: boolean) => {
    if (!isAuthenticated) return;
    mutateServer('POST', '/api/me/reading-list', { storyId, list, active }, `rlist:${list}:${storyId}`);
  };

  const handleSetLibraryStatus = (storyId: string, status: ReadingStatus) => {
    const update = (setter: React.Dispatch<React.SetStateAction<string[]>>, active: boolean) => setter(previous => active ? Array.from(new Set([...previous, storyId])) : previous.filter(id => id !== storyId));
    update(setCurrentlyReading, status === 'currently');
    update(setReadLater, status === 'later');
    update(setCompletedStories, status === 'completed');
    mutateServer('PUT', `/api/me/library/books/${encodeURIComponent(storyId)}/status`, { status }, `library-status:${storyId}`);
  };

  const handleToggleCurrentlyReading = (storyId: string) => {
    const active = !currentlyReading.includes(storyId);
    setCurrentlyReading(prev =>
      prev.includes(storyId) ? prev.filter(id => id !== storyId) : [...prev, storyId]
    );
    syncReadingList(storyId, 'currently', active);
  };

  const handleToggleCompletedStories = (storyId: string) => {
    const isAdding = !completedStories.includes(storyId);
    if (isAdding) {
      handleUpdateAndVerifyUserStats(st => {
        st.completedReadCycles = st.completedReadCycles + 1;
      });
    }
    setCompletedStories(prev =>
      prev.includes(storyId) ? prev.filter(id => id !== storyId) : [...prev, storyId]
    );
    syncReadingList(storyId, 'completed', isAdding);
  };

  const handleToggleReadLater = (storyId: string) => {
    const active = !readLater.includes(storyId);
    setReadLater(prev =>
      prev.includes(storyId) ? prev.filter(id => id !== storyId) : [...prev, storyId]
    );
    syncReadingList(storyId, 'later', active);
  };

  // À l'OUVERTURE d'un chapitre : on enregistre la session de lecture cote
  // SERVEUR (source de verite, identique sur l'app et la PWA). On n'incremente
  // PLUS les compteurs en local (c'etait la cause de l'ecart app/PWA : l'app
  // gonflait a chaque ouverture alors que le serveur ne compte qu'1 fois / 6 h).
  // On NE marque PAS non plus le chapitre comme « lu » ici (sinon un livre d'un
  // chapitre passait a 100 % des l'ouverture) — cf. handleChapterFullyRead.
  const handleMarkChapterRead = (storyId: string, chapterId: string) => {
    setLastReadProgress({ storyId, chapterId });
    if (isAuthenticated) {
      fetch(`/api/stories/${storyId}/read`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ chapterId }),
      }).catch(() => {});
    }
  };

  // Chapitre REELLEMENT lu (defilement jusqu'a la fin) : il compte alors dans la
  // progression (% = chapitres lus / total) et la statistique de succes. Idempotent.
  // Pousse aussi cote SERVEUR (table ChapterRead) : la progression est la meme
  // sur tous les appareils, et l'hydratation au demarrage la restaure.
  const handleChapterFullyRead = (storyId: string, chapterId: string) => {
    if (!currentUser) return;
    const readKey = `${currentUser.id}:${storyId}:${chapterId}`;
    if (readChapters.includes(readKey) || readChapters.includes(chapterId)) return;
    setReadChapters(prev => [...prev, readKey]);
    handleUpdateAndVerifyUserStats(st => { st.chaptersRead = st.chaptersRead + 1; });
    if (isAuthenticated) {
      mutateServer('POST', `/api/stories/${storyId}/chapters/${chapterId}/complete`, undefined, `chread:${chapterId}`);
    }
  };

  return { handleToggleFavorite, handleToggleStoryLike, handleSetLibraryStatus, handleToggleCurrentlyReading, handleToggleCompletedStories, handleToggleReadLater, handleMarkChapterRead, handleChapterFullyRead };
}

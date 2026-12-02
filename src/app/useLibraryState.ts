import { useState, useEffect } from 'react';
import { readUserScopedValue, getFavoritesStorageKey, getLikedStoriesStorageKey, getCurrentlyReadingStorageKey, getCompletedStorageKey, getReadLaterStorageKey, getReadChaptersStorageKey, getLastReadProgressStorageKey } from './userStorage';
import { type User } from '../types';

export interface UseLibraryStateDeps {
  currentUser: User | null;
}

export function useLibraryState({ currentUser }: UseLibraryStateDeps) {
  const [favorites, setFavorites] = useState<string[]>(() => {
    if (!currentUser?.id) return [];
    // Clé par utilisateur, avec migration de l'ancienne clé globale `plume_favorites`.
    return readUserScopedValue(getFavoritesStorageKey(currentUser.id), 'plume_favorites', []);
  });

  const [likedStories, setLikedStories] = useState<string[]>(() => {
    if (!currentUser?.id) return [];
    try {
      const saved = localStorage.getItem(getLikedStoriesStorageKey(currentUser.id));
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!currentUser?.id) return;
    try {
      const savedLikes = localStorage.getItem(getLikedStoriesStorageKey(currentUser.id));
      setLikedStories(savedLikes ? JSON.parse(savedLikes) : []);
    } catch (e) {
      console.error(e);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) return;
    setFavorites(readUserScopedValue<string[]>(getFavoritesStorageKey(currentUser.id), 'plume_favorites', []));
  }, [currentUser?.id]);

  const [currentlyReading, setCurrentlyReading] = useState<string[]>(() => {
    if (!currentUser?.id) return []; // Seeded first book
    return readUserScopedValue(getCurrentlyReadingStorageKey(currentUser.id), 'plume_currently_reading', []);
  });

  const [completedStories, setCompletedStories] = useState<string[]>(() => {
    if (!currentUser?.id) return [];
    return readUserScopedValue<string[]>(getCompletedStorageKey(currentUser.id), 'plume_completed', []);
  });

  const [readLater, setReadLater] = useState<string[]>(() => {
    if (!currentUser?.id) return [];
    return readUserScopedValue<string[]>(getReadLaterStorageKey(currentUser.id), 'plume_read_later', []);
  });

  const [readChapters, setReadChapters] = useState<string[]>(() => {
    if (!currentUser?.id) return [];
    return readUserScopedValue<string[]>(getReadChaptersStorageKey(currentUser.id), 'plume_read_chapters', []);
  });

  const [lastReadProgress, setLastReadProgress] = useState<{ storyId: string; chapterId: string } | null>(() => {
    if (!currentUser?.id) return null;
    return readUserScopedValue<{ storyId: string; chapterId: string } | null>(getLastReadProgressStorageKey(currentUser.id), 'plume_last_read_progress', null);
  });

  // Recharge les listes de lecture propres à l'utilisateur lors d'un changement
  // de compte (connexion/déconnexion sur le même navigateur).
  useEffect(() => {
    if (!currentUser?.id) return;
    setCurrentlyReading(readUserScopedValue(getCurrentlyReadingStorageKey(currentUser.id), 'plume_currently_reading', []));
    setCompletedStories(readUserScopedValue<string[]>(getCompletedStorageKey(currentUser.id), 'plume_completed', []));
    setReadLater(readUserScopedValue<string[]>(getReadLaterStorageKey(currentUser.id), 'plume_read_later', []));
    setReadChapters(readUserScopedValue<string[]>(getReadChaptersStorageKey(currentUser.id), 'plume_read_chapters', []));
    setLastReadProgress(readUserScopedValue<{ storyId: string; chapterId: string } | null>(getLastReadProgressStorageKey(currentUser.id), 'plume_last_read_progress', null));
  }, [currentUser?.id]);

  return { favorites, setFavorites, likedStories, setLikedStories, currentlyReading, setCurrentlyReading, completedStories, setCompletedStories, readLater, setReadLater, readChapters, setReadChapters, lastReadProgress, setLastReadProgress };
}

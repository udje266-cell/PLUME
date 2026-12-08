import { chapterIdFromReadKey } from '../utils/chapterRead';
import { useEffect, useMemo } from 'react';
import { getFavoritesStorageKey, getLikedStoriesStorageKey, getCurrentlyReadingStorageKey, getCompletedStorageKey, getReadLaterStorageKey, getReadChaptersStorageKey, getLastReadProgressStorageKey } from './userStorage';
import { applyStatusBarTheme } from '../utils/native';
import { type User, type ReadingGroup, type GroupMessage } from '../types';

export interface UsePersistenceEffectsDeps {
  currentUser: User | null;
  favorites: string[];
  groups: ReadingGroup[];
  groupMessages: GroupMessage[];
  likedStories: string[];
  currentlyReading: string[];
  completedStories: string[];
  readLater: string[];
  readChapters: string[];
  lastReadProgress: { storyId: string; chapterId: string } | null;
  darkMode: boolean;
}

export function usePersistenceEffects({ currentUser, favorites, groups, groupMessages, likedStories, currentlyReading, completedStories, readLater, readChapters, lastReadProgress, darkMode }: UsePersistenceEffectsDeps) {
  useEffect(() => {
    if (!currentUser?.id) return;
    localStorage.setItem(getFavoritesStorageKey(currentUser.id), JSON.stringify(favorites));
  }, [favorites, currentUser?.id]);

  useEffect(() => {
    try { localStorage.setItem('plume_reading_groups', JSON.stringify(groups)); } catch { /* quota / mode prive : on ignore */ }
  }, [groups]);

  useEffect(() => {
    // Les messages de groupe (stickers/notes vocales inclus) peuvent depasser le
    // quota localStorage (~5 Mo) : on borne au plus recent et on ignore l'echec
    // plutot que de planter sur un QuotaExceededError non capture.
    try {
      localStorage.setItem('plume_group_messages', JSON.stringify(groupMessages));
    } catch {
      try { localStorage.setItem('plume_group_messages', JSON.stringify(groupMessages.slice(-300))); } catch { /* on abandonne le cache */ }
    }
  }, [groupMessages]);

  useEffect(() => {
    if (!currentUser?.id) return;
    localStorage.setItem(getLikedStoriesStorageKey(currentUser.id), JSON.stringify(likedStories));
  }, [likedStories, currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) return;
    localStorage.setItem(getCurrentlyReadingStorageKey(currentUser.id), JSON.stringify(currentlyReading));
  }, [currentlyReading, currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) return;
    localStorage.setItem(getCompletedStorageKey(currentUser.id), JSON.stringify(completedStories));
  }, [completedStories, currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) return;
    localStorage.setItem(getReadLaterStorageKey(currentUser.id), JSON.stringify(readLater));
  }, [readLater, currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) return;
    localStorage.setItem(getReadChaptersStorageKey(currentUser.id), JSON.stringify(readChapters));
  }, [readChapters, currentUser?.id]);
  const readChapterIds = useMemo(
    () => readChapters.map(chapterIdFromReadKey),
    [readChapters],
  );

  useEffect(() => {
    if (!currentUser?.id) return;
    if (lastReadProgress) {
      localStorage.setItem(getLastReadProgressStorageKey(currentUser.id), JSON.stringify(lastReadProgress));
    }
  }, [lastReadProgress, currentUser?.id]);

  useEffect(() => {
    localStorage.setItem('plume_dark_mode', JSON.stringify(darkMode));
    // Apply body and html classes for clean background coloring matching light/dark modes
    if (darkMode) {
      document.documentElement.classList.add('dark');
      document.body.className = 'bg-[#14100D] text-white transition-colors duration-300';
    } else {
      document.documentElement.classList.remove('dark');
      document.body.className = 'bg-[#FFFFFF] text-[#1F2937] transition-colors duration-300';
    }
    // Aligne la barre d'etat native (icones) sur le theme.
    applyStatusBarTheme(darkMode);
  }, [darkMode]);

  return { readChapterIds };
}

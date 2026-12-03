import React, { useEffect, useState } from 'react';
import { type RefreshResource } from '../utils/refreshPlan';
import { Story, Comment, Chapter, type User } from '../types';
import { normalizeSummaryStory, mergeStoriesKeepingContent, mergeFullStories, hasStoryContent, applyChapterContent } from '../utils/storyContent';
import { getDownloadedBook } from '../utils/offline';
import { saveStoriesCache, saveCommentsCache } from '../utils/bootCache';

export interface UseStoriesDataDeps {
  currentUser: User | null;
  normalizeStoryViewsFromStorage: (story: Story) => Story;
  normalizeStoryFavoritesFromStorage: (story: Story) => Story;
  normalizeStoryLikesFromStorage: (story: Story) => Story;
  authHeaders: (extra?: Record<string, string>) => Record<string, string>;
  setStories: React.Dispatch<React.SetStateAction<Story[]>>;
  setStoriesKnown: (known: boolean) => void;
  setComments: React.Dispatch<React.SetStateAction<Comment[]>>;
  normalizeCommentLikesFromStorage: (comment: Comment) => Comment;
  storiesRef: React.RefObject<Story[]>;
  setSelectedStoryForReading: React.Dispatch<React.SetStateAction<Story | null>>;
  selectedStoryForReading: Story | null;
}

export function useStoriesData({ currentUser, normalizeStoryViewsFromStorage, normalizeStoryFavoritesFromStorage, normalizeStoryLikesFromStorage, authHeaders, setStories, setStoriesKnown, setComments, normalizeCommentLikesFromStorage, storiesRef, setSelectedStoryForReading, selectedStoryForReading }: UseStoriesDataDeps) {
  // ── Chargement des récits : listes au format RÉSUMÉ, texte à la demande ──
  const lastRefreshRef = React.useRef<Partial<Record<RefreshResource, number>>>({});
  const initLoadedLoggedInRef = React.useRef(false);
  const refreshUserRef = React.useRef<string | null>(null);
  useEffect(() => { if (!currentUser?.id) refreshUserRef.current = null; }, [currentUser?.id]);

  const normalizeFetchedStory = (story: Story) => normalizeStoryViewsFromStorage(normalizeStoryFavoritesFromStorage(normalizeStoryLikesFromStorage(story)));

  // Lève une erreur si le serveur ne répond pas correctement : l'appelant
  // relance (jamais d'échec silencieux qui laisserait l'accueil vide).
  const loadStoriesSummary = async () => {
    const res = await fetch('/api/stories?fields=summary', { headers: authHeaders() });
    if (!res.ok) throw new Error(`stories HTTP ${res.status}`);
    const fetched: Story[] = await res.json();
    const next = fetched.map((st) => normalizeFetchedStory(normalizeSummaryStory(st)));
    setStories((prev) => mergeStoriesKeepingContent(prev, next));
    setStoriesKnown(true);
    saveStoriesCache(next);
  };

  // Récits de l'auteur connecté, texte complet (éditeurs, gestion d'œuvres).
  const loadMyStoriesFull = async () => {
    if (localStorage.getItem('plume_is_logged_in') !== 'true') return;
    const res = await fetch('/api/stories?mine=1', { headers: authHeaders() });
    if (!res.ok) return;
    const fetched: Story[] = await res.json();
    setStories((prev) => mergeFullStories(prev, fetched.map(normalizeFetchedStory)));
  };

  const loadComments = async () => {
    const res = await fetch('/api/comments', { headers: authHeaders() });
    if (!res.ok) return;
    const fetched: Comment[] = await res.json();
    const next = fetched.map((comment) => normalizeCommentLikesFromStorage(comment));
    setComments(next);
    saveCommentsCache(next);
  };

  // Charge le texte des chapitres d'un récit (lecteur/éditeur). Hors ligne :
  // repli sur la copie téléchargée. Renvoie le récit complet, ou null.
  const ensureStoryContent = async (storyId: string): Promise<Story | null> => {
    const base = storiesRef.current.find((st) => st.id === storyId);
    if (base && hasStoryContent(base)) return base;
    try {
      const res = await fetch(`/api/stories/${encodeURIComponent(storyId)}/chapters`, { headers: authHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const chapters: Chapter[] = await res.json();
      setStories((prev) => prev.map((st) => (st.id === storyId && !hasStoryContent(st) ? applyChapterContent(st, chapters) : st)));
      const result = base ? applyChapterContent(base, chapters) : null;
      setSelectedStoryForReading((cur) => (cur?.id === storyId && !hasStoryContent(cur) ? applyChapterContent(cur, chapters) : cur));
      return result;
    } catch (e) {
      const offline = getDownloadedBook(storyId);
      if (offline) {
        setSelectedStoryForReading((cur) => (cur?.id === storyId && !hasStoryContent(cur) ? offline : cur));
        return offline;
      }
      console.error('[PLUME] Erreur de chargement du texte du récit :', e);
      return null;
    }
  };

  // Lecteur : le texte du récit ouvert est chargé à la demande.
  const [storyContentError, setStoryContentError] = useState<string | null>(null);
  const readingNeedsContent = !!selectedStoryForReading && !hasStoryContent(selectedStoryForReading);
  useEffect(() => {
    if (!selectedStoryForReading || hasStoryContent(selectedStoryForReading)) return;
    const id = selectedStoryForReading.id;
    setStoryContentError(null);
    ensureStoryContent(id).then((full) => { if (!full) setStoryContentError(id); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStoryForReading?.id, readingNeedsContent]);

  return { lastRefreshRef, initLoadedLoggedInRef, refreshUserRef, normalizeFetchedStory, loadStoriesSummary, loadMyStoriesFull, loadComments, ensureStoryContent, storyContentError, setStoryContentError, readingNeedsContent };
}

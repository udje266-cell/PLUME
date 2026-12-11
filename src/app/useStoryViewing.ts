import { consumeDetailIntent } from '../utils/detailIntent';
import type { TFunction } from 'i18next';
import { readLikeMap, STORY_VIEWERS_STORAGE_KEY, mergeLikeIds, realIds, saveLikeMap } from './userStorage';
import { Story, type User } from '../types';
import React, { useState } from 'react';
import { authHeaders } from './serverSync';
import { calculateAge, isUserAgeAllowed } from '../utils/age';
import { getBookProgress } from '../utils/readingProgress';

export interface UseStoryViewingDeps {
  stories: Story[];
  selectedStoryForReading: Story | null;
  currentUser: User | null;
  setStories: React.Dispatch<React.SetStateAction<Story[]>>;
  setSelectedStoryForReading: React.Dispatch<React.SetStateAction<Story | null>>;
  t: TFunction<"app", undefined>;
  setSelectedStoryForDetail: React.Dispatch<React.SetStateAction<Story | null>>;
}

export function useStoryViewing({ stories, selectedStoryForReading, currentUser, setStories, setSelectedStoryForReading, t, setSelectedStoryForDetail }: UseStoryViewingDeps) {
  const handleRecordStoryView = (storyId: string) => {
    const targetStory = stories.find((story) => story.id === storyId) || selectedStoryForReading;
    if (!targetStory || targetStory.id !== storyId) return targetStory || null;

    // L'auteur ne doit pas augmenter les vues de son propre livre.
    if (targetStory.authorId === currentUser?.id) return targetStory;

    const viewMap = readLikeMap(STORY_VIEWERS_STORAGE_KEY);
    const initialViewedBy = mergeLikeIds(realIds(viewMap[storyId]), realIds(targetStory.viewedBy));

    // Deja vu sur cet appareil : on n'incremente rien, on conserve le total serveur.
    if (initialViewedBy.includes(currentUser.id)) {
      return {
        ...targetStory,
        viewedBy: initialViewedBy,
        views: Math.max(initialViewedBy.length, targetStory.views || 0),
      };
    }

    const nextViewedBy = [...initialViewedBy, currentUser.id];
    // Marque locale = uniquement SA propre vue (dedoublonnage sur cet appareil).
    viewMap[storyId] = [currentUser.id];
    saveLikeMap(STORY_VIEWERS_STORAGE_KEY, viewMap);

    // Vue optimiste : on ajoute +1 au total SERVEUR (et non a la liste locale, qui
    // ne contient que cet appareil). Le vrai comptage anti-gonflage (1 / 6 h) est
    // fait par le serveur via /api/stories/:id/read, repris au prochain chargement.
    const nextViews = (targetStory.views || 0) + 1;
    let updatedStoryForSync: Story | null = null;

    setStories((prevStories) => {
      const nextStories = prevStories.map((item) => {
        if (item.id !== storyId) return item;

        updatedStoryForSync = {
          ...item,
          viewedBy: nextViewedBy,
          views: nextViews,
        };

        return updatedStoryForSync;
      });

      return nextStories;
    });

    return updatedStoryForSync || {
      ...targetStory,
      viewedBy: nextViewedBy,
      views: nextViews,
    };
  };

  // Note personnelle de l'utilisateur par histoire (la moyenne publique vit dans story.rating).
  const [myRatings, setMyRatings] = useState<Record<string, number>>({});

  const handleRateStory = (storyId: string, value: number) => {
    const previousRating = myRatings[storyId];
    const rollback = () => setMyRatings(prev => {
      const next = { ...prev };
      if (previousRating === undefined) delete next[storyId];
      else next[storyId] = previousRating;
      return next;
    });
    setMyRatings(prev => ({ ...prev, [storyId]: value })); // retour visuel immédiat
    fetch(`/api/stories/${storyId}/rate`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ value }),
    })
      .then(res => {
        if (!res.ok) { rollback(); return null; }
        return res.json();
      })
      .then(data => {
        if (data && typeof data.rating === 'number') {
          setStories(prev => prev.map(s => (s.id === storyId ? { ...s, rating: data.rating } : s)));
          setSelectedStoryForReading(prev => (prev && prev.id === storyId ? { ...prev, rating: data.rating } : prev));
          setMyRatings(prev => ({ ...prev, [storyId]: data.myRating }));
        }
      })
      .catch(e => { rollback(); console.error('[PLUME] Erreur de notation :', e); });
  };

  // Ouvre un récit. Par défaut on présente d'abord la FICHE (synopsis +
  // sommaire) ; si la lecture est déjà commencée, on reprend directement dans
  // le texte. `force` permet d'entrer dans la lecture depuis la fiche.
  const handleSelectStoryForReading = (story: Story, opts?: { force?: boolean }) => {
    const age = calculateAge(currentUser?.birthDate);
    if (!isUserAgeAllowed(age, story.ageRating) && story.authorId !== currentUser?.id) {
      alert(t('errors.ageRestricted', { rating: story.ageRating === 'all' || !story.ageRating ? t('errors.allAges') : t('errors.agePlus', { age: story.ageRating }), age }));
      return;
    }
    const freshStory = stories.find((s) => s.id === story.id) || story;
    const viewedStory = handleRecordStoryView(freshStory.id) || freshStory;

    // Appui long sur le livre : toujours la fiche de lecture.
    if (!opts?.force && consumeDetailIntent()) {
      setSelectedStoryForDetail(viewedStory);
      setSelectedStoryForReading(null);
      return;
    }
    if (!opts?.force) {
      const prog = getBookProgress(currentUser?.id, viewedStory.id);
      const alreadyStarted = !!prog && ((prog.chapterIndex || 0) > 0 || (prog.percent || 0) > 0);
      if (!alreadyStarted) {
        // Première ouverture : on montre la fiche (synopsis + chapitres/tomes).
        setSelectedStoryForDetail(viewedStory);
        setSelectedStoryForReading(null);
        return;
      }
    }
    setSelectedStoryForDetail(null);
    setSelectedStoryForReading(viewedStory);

    // Charge la note réelle (moyenne + ma note) pour cette histoire.
    fetch(`/api/stories/${viewedStory.id}/rating`, { headers: authHeaders() })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!data) return;
        setMyRatings(prev => ({ ...prev, [viewedStory.id]: data.myRating || 0 }));
        if (typeof data.rating === 'number') {
          setStories(prev => prev.map(s => (s.id === viewedStory.id ? { ...s, rating: data.rating } : s)));
        }
      })
      .catch(() => {});
  };

  return { myRatings, handleRateStory, handleSelectStoryForReading };
}

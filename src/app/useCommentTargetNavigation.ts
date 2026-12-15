import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Story } from '../types';
import { commentTargetFrom, type CommentTarget } from '../utils/commentTarget';

export interface FocusedCommentTarget extends CommentTarget {
  /** Change a chaque ouverture : rouvre le lecteur meme sur le meme recit. */
  nonce: number;
}

export interface UseCommentTargetNavigationDeps {
  stories: Story[];
  selectedStoryForReading: Story | null;
  setStartChapterIndex: React.Dispatch<React.SetStateAction<number | null>>;
  setSelectedStoryForDetail: React.Dispatch<React.SetStateAction<Story | null>>;
  handleSelectStoryForReading: (story: Story, opts?: { force?: boolean }) => void;
}

/**
 * Notification de commentaire (panneau ou push) → ouvre le chapitre concerne,
 * avec le fil de commentaires ouvert sur le bon paragraphe et le champ de
 * reponse pret. Si le recit n'est pas encore charge (demarrage a froid depuis
 * un push), la cible attend que la liste des recits arrive.
 */
export function useCommentTargetNavigation({
  stories, selectedStoryForReading, setStartChapterIndex, setSelectedStoryForDetail, handleSelectStoryForReading,
}: UseCommentTargetNavigationDeps) {
  const [commentTarget, setCommentTarget] = useState<FocusedCommentTarget | null>(null);
  const pendingRef = useRef<CommentTarget | null>(null);
  const nonceRef = useRef(0);

  const tryOpen = useCallback((target: CommentTarget): boolean => {
    const story = stories.find((s) => s.id === target.storyId);
    if (!story) return false;
    const idx = story.chapters.findIndex((c) => c.id === target.chapterId);
    nonceRef.current += 1;
    setCommentTarget(idx >= 0 ? { ...target, nonce: nonceRef.current } : null);
    setStartChapterIndex(idx >= 0 ? idx : null);
    setSelectedStoryForDetail(null);
    handleSelectStoryForReading(story, { force: true });
    return true;
  }, [stories, setStartChapterIndex, setSelectedStoryForDetail, handleSelectStoryForReading]);

  const openCommentTarget = useCallback((target: CommentTarget) => {
    pendingRef.current = tryOpen(target) ? null : target;
  }, [tryOpen]);

  // Recit arrive apres coup (demarrage a froid) : on rejoue la cible en attente.
  useEffect(() => {
    const pending = pendingRef.current;
    if (pending && tryOpen(pending)) pendingRef.current = null;
  }, [tryOpen]);

  // Lecteur ferme : la cible est consommee.
  useEffect(() => {
    if (!selectedStoryForReading) setCommentTarget(null);
  }, [selectedStoryForReading]);

  // Tap sur un push de commentaire.
  useEffect(() => {
    const onPushOpen = (e: Event) => {
      const target = commentTargetFrom((e as CustomEvent).detail);
      if (target) openCommentTarget(target);
    };
    window.addEventListener('plume:push-open', onPushOpen);
    return () => window.removeEventListener('plume:push-open', onPushOpen);
  }, [openCommentTarget]);

  return { commentTarget, openCommentTarget };
}

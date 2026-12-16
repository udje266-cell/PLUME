import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Story } from '../types';
import { commentTargetFrom, type CommentTarget } from '../utils/commentTarget';
import { chapterTargetFrom } from '../utils/pushTarget';

/** Nouveau chapitre (push) : le recit et le chapitre a ouvrir, sans commentaire. */
export interface ChapterTarget { storyId: string; chapterId: string }

// Temps laisse a la liste des recits pour contenir un chapitre tout juste publie
// (cache local plus ancien) avant d'ouvrir le recit sans chapitre precis.
const CHAPTER_WAIT_MS = 8000;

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
  const pendingChapterRef = useRef<{ target: ChapterTarget; deadline: number } | null>(null);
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
    pendingChapterRef.current = null;
    pendingRef.current = tryOpen(target) ? null : target;
  }, [tryOpen]);

  // Nouveau chapitre : ouvre directement ce chapitre dans le lecteur. Si le
  // chapitre n'est pas encore dans la liste (cache plus ancien), on attend
  // qu'il arrive ; passe le delai, on ouvre le recit tel quel.
  const tryOpenChapter = useCallback((target: ChapterTarget, deadline: number): boolean => {
    const story = stories.find((s) => s.id === target.storyId);
    if (!story) return false;
    const idx = story.chapters.findIndex((c) => c.id === target.chapterId);
    if (idx < 0 && Date.now() < deadline) return false;
    setCommentTarget(null);
    setSelectedStoryForDetail(null);
    if (idx >= 0) {
      setStartChapterIndex(idx);
      handleSelectStoryForReading(story, { force: true });
    } else {
      handleSelectStoryForReading(story);
    }
    return true;
  }, [stories, setStartChapterIndex, setSelectedStoryForDetail, handleSelectStoryForReading]);
  const tryOpenChapterRef = useRef(tryOpenChapter);
  tryOpenChapterRef.current = tryOpenChapter;

  const openChapterTarget = useCallback((target: ChapterTarget) => {
    pendingRef.current = null;
    const deadline = Date.now() + CHAPTER_WAIT_MS;
    if (tryOpenChapter(target, deadline)) { pendingChapterRef.current = null; return; }
    pendingChapterRef.current = { target, deadline };
    window.setTimeout(() => {
      const p = pendingChapterRef.current;
      if (p && p.target === target && tryOpenChapterRef.current(p.target, p.deadline)) pendingChapterRef.current = null;
    }, CHAPTER_WAIT_MS + 50);
  }, [tryOpenChapter]);

  // Recit arrive apres coup (demarrage a froid) : on rejoue la cible en attente.
  useEffect(() => {
    const pending = pendingRef.current;
    if (pending && tryOpen(pending)) pendingRef.current = null;
    const pendingChapter = pendingChapterRef.current;
    if (pendingChapter && tryOpenChapter(pendingChapter.target, pendingChapter.deadline)) pendingChapterRef.current = null;
  }, [tryOpen, tryOpenChapter]);

  // Lecteur ferme : la cible est consommee.
  useEffect(() => {
    if (!selectedStoryForReading) setCommentTarget(null);
  }, [selectedStoryForReading]);

  // Tap sur un push de commentaire ou de nouveau chapitre.
  useEffect(() => {
    const onPushOpen = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const target = commentTargetFrom(detail);
      if (target) { openCommentTarget(target); return; }
      const chapter = chapterTargetFrom(detail);
      if (chapter) openChapterTarget(chapter);
    };
    window.addEventListener('plume:push-open', onPushOpen);
    return () => window.removeEventListener('plume:push-open', onPushOpen);
  }, [openCommentTarget, openChapterTarget]);

  return { commentTarget, openCommentTarget };
}

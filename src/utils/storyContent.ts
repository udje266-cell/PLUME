/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Contenu des chapitres chargé À LA DEMANDE : les listes arrivent au format
 * résumé (sans texte), le texte est chargé à l'ouverture du lecteur/éditeur.
 */

import type { Chapter, Story } from '../types';

/** Vrai si le texte des chapitres est disponible (récits locaux/hors ligne inclus). */
export function hasStoryContent(story: Pick<Story, 'contentLoaded'> | null | undefined): boolean {
  return !!story && story.contentLoaded !== false;
}

/** Normalise un récit reçu au format résumé (content absent -> ''). */
export function normalizeSummaryStory(story: Story): Story {
  return {
    ...story,
    contentLoaded: false,
    chapters: (story.chapters || []).map((c) => ({ ...c, content: typeof c.content === 'string' ? c.content : '' })),
  };
}

/** Applique le texte de chapitres chargés (GET /api/stories/:id/chapters). */
export function applyChapterContent(story: Story, loaded: Pick<Chapter, 'id' | 'content'>[]): Story {
  const byId = new Map(loaded.map((c) => [c.id, c]));
  return {
    ...story,
    contentLoaded: true,
    chapters: (story.chapters || []).map((c) => {
      const f = byId.get(c.id);
      return f ? { ...c, content: f.content || '' } : c;
    }),
  };
}

/**
 * Remplace les récits par une liste fraîche au format résumé SANS perdre le
 * texte déjà chargé : un chapitre garde son contenu tant que son
 * `contentUpdatedAt` n'a pas changé.
 */
export function mergeStoriesKeepingContent(prev: Story[], next: Story[]): Story[] {
  const prevById = new Map(prev.map((s) => [s.id, s]));
  return next.map((s) => {
    const old = prevById.get(s.id);
    if (s.contentLoaded !== false || !old || !hasStoryContent(old)) return s;
    const oldChapters = new Map((old.chapters || []).map((c) => [c.id, c]));
    let complete = true;
    const chapters = (s.chapters || []).map((c) => {
      const oc = oldChapters.get(c.id);
      if (oc && (oc.contentUpdatedAt ?? null) === (c.contentUpdatedAt ?? null)) return { ...c, content: oc.content };
      complete = false;
      return c;
    });
    return { ...s, chapters, contentLoaded: complete };
  });
}

/** Remplace les récits de l'auteur par leur version complète (ajoute les absents). */
export function mergeFullStories(current: Story[], full: Story[]): Story[] {
  const fullById = new Map(full.map((s) => [s.id, { ...s, contentLoaded: true }]));
  const merged = current.map((s) => fullById.get(s.id) || s);
  const known = new Set(current.map((s) => s.id));
  return [...merged, ...full.filter((s) => !known.has(s.id)).map((s) => ({ ...s, contentLoaded: true }))];
}

/** Nombre de mots : texte si chargé, sinon statistique serveur. */
export function chapterWordCount(c: { content?: string | null; wordCount?: number }): number {
  if (c.content) return c.content.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  return typeof c.wordCount === 'number' ? c.wordCount : 0;
}

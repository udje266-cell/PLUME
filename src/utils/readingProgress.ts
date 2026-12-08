/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Progression de lecture PERSISTANTE et PAR LIVRE. On mémorise, pour chaque
 * récit, le chapitre en cours, la position de défilement et le pourcentage réel
 * → on reprend exactement là où on s'était arrêté, même après avoir lu d'autres
 * livres entre-temps.
 */

import { contentToParagraphs } from './chapterParagraphs';

export interface BookProgress {
  chapterIndex: number;
  scrollRatio: number; // 0..1 dans le chapitre courant (repli historique)
  paragraphIndex?: number; // index du paragraphe en cours -> reprise a la ligne
  percent: number;     // 0..100 sur l'ensemble du livre (calcule sur les paragraphes)
  updatedAt: string;
}

const keyFor = (userId?: string) => `plume_book_progress_${userId || 'guest'}`;

function readAll(userId?: string): Record<string, BookProgress> {
  try {
    const raw = localStorage.getItem(keyFor(userId));
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === 'object' ? obj : {};
  } catch {
    return {};
  }
}

export function getSavedBookProgress(userId: string): Record<string, BookProgress> {
  return readAll(userId);
}

export function getBookProgress(userId: string | undefined, storyId: string): BookProgress | null {
  return readAll(userId)[storyId] || null;
}

export function saveBookProgress(
  userId: string | undefined,
  storyId: string,
  p: { chapterIndex: number; scrollRatio: number; percent: number; paragraphIndex?: number; updatedAt?: string },
): void {
  try {
    const all = readAll(userId);
    all[storyId] = {
      chapterIndex: p.chapterIndex,
      scrollRatio: Math.max(0, Math.min(1, p.scrollRatio)),
      paragraphIndex: typeof p.paragraphIndex === 'number' && p.paragraphIndex >= 0 ? Math.round(p.paragraphIndex) : undefined,
      percent: Math.max(0, Math.min(100, Math.round(p.percent))),
      // Un horodatage fourni (ex. celui du serveur) est conservé : recopier une
      // valeur serveur ne doit pas la rendre artificiellement « plus récente ».
      updatedAt: p.updatedAt || new Date().toISOString(),
    };
    localStorage.setItem(keyFor(userId), JSON.stringify(all));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('plume:book-progress', { detail: { userId, storyId } }));
    }
  } catch {
    /* ignore */
  }
}

export { CHAPTER_READ_PERCENT } from './chapterRead';

// ── Progression UNIQUE (accueil, bibliothèque, profil) ──

/** Ligne de progression telle que renvoyée par le serveur (/api/me/library). */
export interface ServerBookProgress {
  storyId: string;
  chapterId: string;
  progressPercent: number; // 0..100 DANS le chapitre
  paragraphIndex?: number | null;
  lastReadAt: string;
}

interface ProgressChapter { id: string; isPublished: boolean; content?: string; paragraphCount?: number }
interface ProgressStory { id: string; chapters: ProgressChapter[] }

export interface ResolvedBookProgress {
  percent: number;        // 0..100 sur le livre (formule unique)
  chapterIndex: number;   // index parmi les chapitres PUBLIÉS
  chapterFraction: number; // 0..1 dans le chapitre courant
  paragraphIndex: number;
  updatedAt: string;
  source: 'server' | 'local' | 'none';
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
const stampOf = (v?: string) => (v ? new Date(v).getTime() || 0 : 0);

/** Poids de chaque chapitre publié = son nombre de paragraphes (même calcul que la liseuse). */
function chapterWeights(chapters: ProgressChapter[]): number[] {
  const counts = chapters.map((c) => (c.content ? contentToParagraphs(c.content).length : (c.paragraphCount ?? 0)));
  // Sans contenu chargé, chaque chapitre pèse 1 (repli stable).
  return counts.some((n) => n > 0) ? counts.map((n) => Math.max(1, n)) : chapters.map(() => 1);
}

/**
 * Pourcentage du LIVRE (0..100), formule UNIQUE partagée par la liseuse,
 * l'accueil, la bibliothèque et le profil : paragraphes lus / paragraphes publiés.
 */
export function bookPercent(chapterParagraphCounts: number[], chapterIndex: number, paragraphsReadInChapter: number): number {
  return bookPercentFromParagraph(buildParaMeta(chapterParagraphCounts), chapterIndex, paragraphsReadInChapter);
}

/**
 * Progression de référence d'un livre. La valeur SERVEUR la plus récente fait
 * foi ; le cache local ne l'emporte que s'il est STRICTEMENT plus récent
 * (lecture hors ligne pas encore synchronisée).
 */
export function resolveBookProgress(
  story: ProgressStory,
  local: BookProgress | null,
  remote?: ServerBookProgress | null,
): ResolvedBookProgress {
  const chapters = (story.chapters || []).filter((c) => c.isPublished);
  if (!chapters.length) return { percent: 0, chapterIndex: 0, chapterFraction: 0, paragraphIndex: 0, updatedAt: '', source: 'none' };
  const counts = chapterWeights(chapters);
  const remoteIndex = remote ? chapters.findIndex((c) => c.id === remote.chapterId) : -1;
  const localWins = !!local && (remoteIndex < 0 || stampOf(local.updatedAt) > stampOf(remote!.lastReadAt));
  if (remote && remoteIndex >= 0 && !localWins) {
    const count = counts[remoteIndex];
    const read = typeof remote.paragraphIndex === 'number'
      ? Math.min(count, Math.max(0, remote.paragraphIndex))
      : count * clamp01(remote.progressPercent / 100);
    return {
      percent: bookPercent(counts, remoteIndex, read),
      chapterIndex: remoteIndex,
      chapterFraction: clamp01(read / count),
      paragraphIndex: Math.min(count - 1, Math.round(read)),
      updatedAt: remote.lastReadAt,
      source: 'server',
    };
  }
  if (local) {
    const ci = Math.max(0, Math.min(local.chapterIndex, chapters.length - 1));
    const count = counts[ci];
    const done = local.percent >= 100 || local.scrollRatio >= 0.995;
    const read = done ? count
      : typeof local.paragraphIndex === 'number' ? Math.min(count, local.paragraphIndex)
      : count * clamp01(local.scrollRatio);
    // Ancienne sauvegarde sans paragraphe : on garde le pourcentage de la liseuse.
    const percent = done || typeof local.paragraphIndex === 'number'
      ? bookPercent(counts, ci, read)
      : Math.max(0, Math.min(100, Math.round(local.percent)));
    return {
      percent,
      chapterIndex: ci,
      chapterFraction: clamp01(read / count),
      // Borné : le chapitre a pu raccourcir depuis la sauvegarde locale.
      paragraphIndex: Math.max(0, Math.min(count - 1, local.paragraphIndex ?? Math.round(read))),
      updatedAt: local.updatedAt,
      source: 'local',
    };
  }
  return { percent: 0, chapterIndex: 0, chapterFraction: 0, paragraphIndex: 0, updatedAt: '', source: 'none' };
}

/** Dernière copie de la bibliothèque serveur (mise en cache par LibraryView). */
export function getCachedServerProgress(userId: string | undefined, storyId: string): ServerBookProgress | null {
  try {
    const raw = localStorage.getItem(`plume_library_${userId || 'guest'}`);
    const rows = raw ? JSON.parse(raw)?.progress : null;
    if (!Array.isArray(rows)) return null;
    return rows.find((r: ServerBookProgress) => r && r.storyId === storyId) || null;
  } catch {
    return null;
  }
}

/**
 * Helper pour l'accueil / le profil : progression unique d'un livre pour un
 * utilisateur (serveur en cache + cache local), avec la même formule partout.
 */
export function getStoryProgress(
  userId: string | undefined,
  story: ProgressStory,
  remote?: ServerBookProgress | null,
): ResolvedBookProgress {
  return resolveBookProgress(story, getBookProgress(userId, story.id), remote ?? getCachedServerProgress(userId, story.id));
}

// ── Progression basée sur les PARAGRAPHES (helpers PURS, testables) ──

export interface ParaMeta {
  counts: number[];      // nombre de paragraphes par chapitre (>= 1)
  cumulative: number[];  // paragraphes cumulés AVANT chaque chapitre
  total: number;         // total des paragraphes du livre (>= 1)
}

/** Construit les métriques de paragraphes à partir du compte par chapitre. */
export function buildParaMeta(paragraphCounts: number[]): ParaMeta {
  const counts = (paragraphCounts || []).map((c) => Math.max(1, Math.floor(c) || 1));
  const cumulative: number[] = [];
  let acc = 0;
  for (const c of counts) { cumulative.push(acc); acc += c; }
  return { counts, cumulative, total: Math.max(1, acc) };
}

/**
 * Pourcentage de lecture du LIVRE (0..100) calculé sur les paragraphes :
 * (paragraphes des chapitres précédents + paragraphe courant) / total.
 */
export function bookPercentFromParagraph(meta: ParaMeta, chapterIndex: number, paraIndex: number): number {
  if (!meta || !meta.counts.length) return 0;
  const ci = Math.max(0, Math.min(chapterIndex, meta.counts.length - 1));
  const chapCount = meta.counts[ci] || 1;
  const p = Math.max(0, Math.min(paraIndex, chapCount));
  const readParas = (meta.cumulative[ci] || 0) + p;
  return Math.max(0, Math.min(100, Math.round((readParas / meta.total) * 100)));
}

/** Fraction (0..100) de paragraphes lus DANS le chapitre courant (pour le serveur). */
export function chapterParaFraction(paraIndex: number, chapterParaCount: number): number {
  const count = Math.max(1, chapterParaCount);
  return Math.max(0, Math.min(100, Math.round((Math.max(0, paraIndex) / count) * 100)));
}

/** Reconvertit une fraction serveur (0..1) en index de paragraphe cible. */
export function paragraphFromChapterFraction(fraction: number, chapterParaCount: number): number {
  const count = Math.max(1, chapterParaCount);
  const f = Math.max(0, Math.min(1, fraction));
  return Math.min(count - 1, Math.max(0, Math.round(f * count)));
}

/** Trouve l'ancêtre défilable d'un élément (sinon null → window). */
export function getScrollParent(el: HTMLElement | null): HTMLElement | null {
  let p = el?.parentElement || null;
  while (p) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 4) return p;
    p = p.parentElement;
  }
  return null;
}

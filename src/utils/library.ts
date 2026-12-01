import type { Story } from '../types';
import type { BookProgress } from './readingProgress';
import { resolveBookProgress } from './readingProgress';

export type ReadingStatus = 'currently' | 'later' | 'completed';
export type LibrarySort = 'recent' | 'title' | 'author';
export interface ReaderCollection { id: string; name: string; createdAt: string; books: { storyId: string; addedAt: string }[]; }
export interface LibrarySnapshot {
  collections: ReaderCollection[];
  entries: { storyId: string; list: string; createdAt: string }[];
  favorites: { storyId: string; createdAt: string }[];
  progress: { storyId: string; chapterId: string; progressPercent: number; paragraphIndex?: number | null; lastReadAt: string }[];
  history: { storyId: string; addedAt: string; lastOpenedAt: string }[];
  reads: { storyId: string; chapterId: string }[];
}
export const EMPTY_LIBRARY: LibrarySnapshot = { collections: [], entries: [], favorites: [], progress: [], history: [], reads: [] };
export const normalizeSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr');
const stamp = (value?: string) => value ? new Date(value).getTime() || 0 : 0;

/** Progression unique : délègue à resolveBookProgress (serveur le plus récent = référence). */
export function libraryProgress(story: Story, local: BookProgress | null, remote?: LibrarySnapshot['progress'][number]) {
  return resolveBookProgress(story, local, remote);
}

export function libraryStatus(id: string, percent: number, lists: Record<ReadingStatus, string[]>): ReadingStatus {
  if (lists.completed.includes(id)) return 'completed';
  if (lists.currently.includes(id)) return 'currently';
  if (lists.later.includes(id)) return 'later';
  return percent >= 100 ? 'completed' : percent > 0 ? 'currently' : 'later';
}

/** Only chapters actually published since the last visit/addition count as new. */
export function newLibraryChapters(story: Story, baseline: string, readChapterIds: string[]): number {
  const since = stamp(baseline);
  if (!since) return 0;
  return story.chapters.filter(chapter => chapter.isPublished && stamp(chapter.publishedAt || chapter.publishDate) > since && !readChapterIds.includes(chapter.id)).length;
}

export function sortLibraryBooks<T extends { story: Story; addedAt: string }>(books: T[], sort: LibrarySort): T[] {
  return [...books].sort((a, b) => sort === 'title' ? a.story.title.localeCompare(b.story.title, 'fr', { sensitivity: 'base' }) :
    sort === 'author' ? a.story.authorName.localeCompare(b.story.authorName, 'fr', { sensitivity: 'base' }) : stamp(b.addedAt) - stamp(a.addedAt));
}

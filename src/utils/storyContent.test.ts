import { describe, it, expect } from 'vitest';
import type { Story, Chapter } from '../types';
import { applyChapterContent, chapterWordCount, hasStoryContent, mergeFullStories, mergeStoriesKeepingContent, normalizeSummaryStory } from './storyContent';
import { dueResources, resourcesForTab } from './refreshPlan';
import { chapterTextStats, ChapterStatsCache } from '../server/chapterStats';
import { storyMinutes } from './readingTime';

const ch = (id: string, extra: Partial<Chapter> = {}): Chapter => ({ id, title: id, content: undefined as unknown as string, publishDate: '', isPublished: true, views: 0, reads: 0, ...extra });
const story = (id: string, chapters: Chapter[], extra: Partial<Story> = {}): Story => ({ id, chapters } as unknown as Story & typeof extra);

describe('storyContent', () => {
  it('normalizes a summary story as not loaded with empty content', () => {
    const s = normalizeSummaryStory(story('s1', [ch('c1', { wordCount: 10 })]));
    expect(s.contentLoaded).toBe(false);
    expect(s.chapters[0].content).toBe('');
    expect(hasStoryContent(s)).toBe(false);
  });

  it('treats local or downloaded stories (no flag) as loaded', () => {
    expect(hasStoryContent(story('s', []))).toBe(true);
  });

  it('applies loaded chapter content', () => {
    const s = applyChapterContent(normalizeSummaryStory(story('s1', [ch('c1')])), [{ id: 'c1', content: '<p>Bonjour</p>' }]);
    expect(s.contentLoaded).toBe(true);
    expect(s.chapters[0].content).toBe('<p>Bonjour</p>');
  });

  it('keeps already loaded content when the chapter text did not change', () => {
    const prev = [applyChapterContent(normalizeSummaryStory(story('s1', [ch('c1', { contentUpdatedAt: 'a' })])), [{ id: 'c1', content: 'txt' }])];
    const next = [normalizeSummaryStory(story('s1', [ch('c1', { contentUpdatedAt: 'a' })]))];
    const merged = mergeStoriesKeepingContent(prev, next);
    expect(merged[0].contentLoaded).toBe(true);
    expect(merged[0].chapters[0].content).toBe('txt');
  });

  it('drops loaded content when the chapter text changed', () => {
    const prev = [applyChapterContent(normalizeSummaryStory(story('s1', [ch('c1', { contentUpdatedAt: 'a' })])), [{ id: 'c1', content: 'old' }])];
    const next = [normalizeSummaryStory(story('s1', [ch('c1', { contentUpdatedAt: 'b' })]))];
    expect(mergeStoriesKeepingContent(prev, next)[0].contentLoaded).toBe(false);
  });

  it('replaces and appends full own stories', () => {
    const merged = mergeFullStories([normalizeSummaryStory(story('a', []))], [story('a', []), story('b', [])]);
    expect(merged.map((s) => [s.id, s.contentLoaded])).toEqual([['a', true], ['b', true]]);
  });

  it('counts words from content, else from server stats', () => {
    expect(chapterWordCount({ content: '<p>un deux</p> trois' })).toBe(3);
    expect(chapterWordCount({ content: '', wordCount: 440 })).toBe(440);
    expect(storyMinutes({ chapters: [ch('c', { content: '', wordCount: 440 })] })).toBe(2);
  });
});

describe('refreshPlan', () => {
  it('only returns resources older than the minimal interval', () => {
    expect(dueResources(['stories', 'groups'], { stories: 1000 }, 30_000, 60_000)).toEqual(['groups']);
    expect(dueResources(['stories'], { stories: 1000 }, 61_000, 60_000)).toEqual(['stories']);
  });
  it('maps tabs to their own data only', () => {
    expect(resourcesForTab('messages')).toEqual(['conversations', 'groups']);
    expect(resourcesForTab('unknown')).toEqual([]);
  });
});

describe('chapterStats', () => {
  it('computes words and paragraphs', () => {
    expect(chapterTextStats('<p>Un deux</p><p>trois</p>')).toEqual({ wordCount: 3, paragraphCount: 2 });
    expect(chapterTextStats(null)).toEqual({ wordCount: 0, paragraphCount: 0 });
  });
  it('invalidates the cache on stamp change', () => {
    const cache = new ChapterStatsCache(1);
    cache.set('a', 't1', { wordCount: 1, paragraphCount: 1 });
    expect(cache.get('a', 't1')).toEqual({ wordCount: 1, paragraphCount: 1 });
    expect(cache.get('a', 't2')).toBeUndefined();
    cache.set('b', 't1', { wordCount: 2, paragraphCount: 1 });
    expect(cache.get('a', 't1')).toBeUndefined();
  });
});

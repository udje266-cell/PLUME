import { describe, expect, it } from 'vitest';
import { CHAPTER_READ_PERCENT, chapterIdFromReadKey, mergeFullyRead } from './chapterRead';

describe('chapterRead', () => {
  it('fusionne les sources sans doublon de chapitre', () => {
    const merged = mergeFullyRead(
      [{ storyId: 's', chapterId: 'c1' }],
      [{ storyId: 's', chapterId: 'c1' }, { storyId: 's', chapterId: 'c2' }],
    );
    expect(merged.map((r) => r.chapterId)).toEqual(['c1', 'c2']);
  });

  it('extrait l\'id de chapitre des cles locales et accepte un id nu', () => {
    expect(chapterIdFromReadKey('u1:s1:c9')).toBe('c9');
    expect(chapterIdFromReadKey('c9')).toBe('c9');
  });

  it('seuil de lecture autour de 90 %', () => {
    expect(CHAPTER_READ_PERCENT).toBe(90);
  });
});

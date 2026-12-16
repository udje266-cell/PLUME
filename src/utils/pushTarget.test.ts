import { describe, expect, it } from 'vitest';
import { chapterTargetFrom, pushTargetFromSearch, stripPushTarget } from './pushTarget';

describe('pushTargetFromSearch', () => {
  it('reads a comment target with its paragraph', () => {
    expect(pushTargetFromSearch('?pushStory=s1&pushChapter=c2&pushComment=m3&pushPara=4'))
      .toEqual({ storyId: 's1', chapterId: 'c2', commentId: 'm3', paragraphIndex: '4' });
  });

  it('reads a new chapter target', () => {
    expect(pushTargetFromSearch('?pushStory=s1&pushChapter=c2')).toEqual({ storyId: 's1', chapterId: 'c2' });
  });

  it('reads conversations and groups, including the old links', () => {
    expect(pushTargetFromSearch('?pushChat=k1')).toEqual({ conversationId: 'k1' });
    expect(pushTargetFromSearch('?chat=k1')).toEqual({ conversationId: 'k1' });
    expect(pushTargetFromSearch('?pushGroup=g1')).toEqual({ groupId: 'g1' });
  });

  it('ignores ordinary links and bad paragraph numbers', () => {
    expect(pushTargetFromSearch('?recit=abc')).toBeNull();
    expect(pushTargetFromSearch('')).toBeNull();
    expect(pushTargetFromSearch('?pushStory=s&pushChapter=c&pushComment=m&pushPara=x')).toEqual({ storyId: 's', chapterId: 'c', commentId: 'm' });
  });
});

describe('stripPushTarget', () => {
  it('removes only the notification parameters', () => {
    expect(stripPushTarget('https://plume.test/?pushStory=s&pushChapter=c&recit=r#x')).toBe('/?recit=r#x');
    expect(stripPushTarget('https://plume.test/?pushChat=k')).toBe('/');
  });
});

describe('chapterTargetFrom', () => {
  it('matches a new chapter but not a comment', () => {
    expect(chapterTargetFrom({ storyId: 's', chapterId: 'c' })).toEqual({ storyId: 's', chapterId: 'c' });
    expect(chapterTargetFrom({ storyId: 's', chapterId: 'c', commentId: 'm' })).toBeNull();
    expect(chapterTargetFrom({ storyId: 's', chapterId: '', commentId: '' })).toBeNull();
  });
});

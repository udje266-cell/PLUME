import { describe, it, expect } from 'vitest';
import { commentTargetFrom, notificationChapterLabel } from './commentTarget';

const num = (n: number) => `Chapitre ${n}`;
const stories = [{ id: 's1', chapters: [{ id: 'c1', title: 'Le départ' }, { id: 'c2', title: 'Chapitre 2 : la nuit' }, { id: 'c3', title: '' }] }] as any;

describe('commentTargetFrom', () => {
  it('rend la cible complete', () => {
    expect(commentTargetFrom({ storyId: 's1', chapterId: 'c1', commentId: 'k1', paragraphIndex: 3 }))
      .toEqual({ storyId: 's1', chapterId: 'c1', commentId: 'k1', paragraphIndex: 3 });
  });
  it('accepte un paragraphe en texte (donnees de push)', () => {
    expect(commentTargetFrom({ storyId: 's1', chapterId: 'c1', commentId: 'k1', paragraphIndex: '4' })?.paragraphIndex).toBe(4);
  });
  it('ignore un paragraphe invalide', () => {
    expect(commentTargetFrom({ storyId: 's1', chapterId: 'c1', commentId: 'k1', paragraphIndex: 'x' })?.paragraphIndex).toBeNull();
    expect(commentTargetFrom({ storyId: 's1', chapterId: 'c1', commentId: 'k1', paragraphIndex: -1 })?.paragraphIndex).toBeNull();
  });
  it('refuse une cible incomplete', () => {
    expect(commentTargetFrom({ storyId: 's1', chapterId: 'c1' })).toBeNull();
    expect(commentTargetFrom({ conversationId: 'x' } as any)).toBeNull();
    expect(commentTargetFrom(null)).toBeNull();
  });
});

describe('notificationChapterLabel', () => {
  it('numero et titre du chapitre', () => {
    expect(notificationChapterLabel({ storyId: 's1', chapterId: 'c1', commentId: 'k' }, stories, num)).toBe('Chapitre 1 · Le départ');
  });
  it('pas de doublon quand le titre contient deja « Chapitre »', () => {
    expect(notificationChapterLabel({ storyId: 's1', chapterId: 'c2', commentId: 'k' }, stories, num)).toBe('Chapitre 2 : la nuit');
  });
  it('numero seul sans titre', () => {
    expect(notificationChapterLabel({ storyId: 's1', chapterId: 'c3', commentId: 'k' }, stories, num)).toBe('Chapitre 3');
  });
  it('titre du serveur quand le recit n est pas charge', () => {
    expect(notificationChapterLabel({ storyId: 'zz', chapterId: 'c9', commentId: 'k', chapterTitle: 'Épilogue' }, stories, num)).toBe('Épilogue');
  });
  it('rien pour une notification sans commentaire', () => {
    expect(notificationChapterLabel({ storyId: 's1', chapterId: 'c1' }, stories, num)).toBeNull();
  });
});

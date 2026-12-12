import { describe, it, expect } from 'vitest';
import { ANONYMOUS_AUTHOR_ID, maskAnonymousAuthor, shouldHideAuthor } from './anonymousAuthor';

const story = {
  id: 's1',
  title: 'Nuit blanche',
  isAnonymous: true,
  authorId: 'u-auteur',
  author: { id: 'u-auteur', username: 'Plume', avatar: 'https://x/a.png', isVerified: true },
  authorName: 'Plume',
  authorAvatar: 'https://x/a.png',
  authorVerified: true,
};

describe('publication anonyme', () => {
  it("cache l'auteur aux visiteurs et aux autres membres", () => {
    for (const viewer of [null, undefined, { id: 'u-autre' }]) {
      const out = maskAnonymousAuthor(story, viewer);
      expect(out.authorId).toBe(ANONYMOUS_AUTHOR_ID);
      expect(out.author.id).toBe(ANONYMOUS_AUTHOR_ID);
      expect(out.authorName).toBe('Anonyme');
      expect(out.authorAvatar).toBe('');
      expect(out.authorVerified).toBe(false);
      expect(JSON.stringify(out)).not.toContain('u-auteur');
      expect(JSON.stringify(out)).not.toContain('Plume');
    }
  });

  it("laisse l'auteur et l'administration voir le vrai compte", () => {
    expect(maskAnonymousAuthor(story, { id: 'u-auteur' }).authorId).toBe('u-auteur');
    expect(maskAnonymousAuthor(story, { id: 'u-admin', isAdmin: true }).authorName).toBe('Plume');
  });

  it('ne touche pas une histoire publiee normalement', () => {
    const normal = { ...story, isAnonymous: false };
    expect(shouldHideAuthor(normal, null)).toBe(false);
    expect(maskAnonymousAuthor(normal, null)).toBe(normal);
  });
});

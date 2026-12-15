import { describe, it, expect } from 'vitest';
import { swipeOffset, swipeDirection, SWIPE_REPLY_THRESHOLD } from './swipeReply';

describe('glisser pour repondre', () => {
  it('ne bouge pas vers la gauche et plafonne vers la droite', () => {
    expect(swipeOffset(-40)).toBe(0);
    expect(swipeOffset(40)).toBe(22);
    expect(swipeOffset(1000)).toBe(84);
  });
  it('atteint le seuil avec un glisse franc', () => {
    expect(swipeOffset(110)).toBeGreaterThanOrEqual(SWIPE_REPLY_THRESHOLD);
    expect(swipeOffset(60)).toBeLessThan(SWIPE_REPLY_THRESHOLD);
  });
  it('laisse le defilement vertical tranquille', () => {
    expect(swipeDirection(3, 2)).toBeNull();
    expect(swipeDirection(20, 4)).toBe('reply');
    expect(swipeDirection(10, 30)).toBe('other');
    expect(swipeDirection(-20, 2)).toBe('other');
  });
});

import { describe, it, expect } from 'vitest';
import { levelFromXp, xpForLevel, levelProgress } from './leveling';

describe('leveling thresholds', () => {
  it('reaching exactly the threshold gives the next level', () => {
    for (let level = 2; level <= 100; level++) {
      const threshold = xpForLevel(level);
      expect(levelFromXp(threshold)).toBe(level);
      expect(levelFromXp(threshold - 1)).toBe(level - 1);
    }
  });

  it('returns level 1 for zero, negative or invalid xp', () => {
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(-50)).toBe(1);
    expect(levelFromXp(Number.NaN)).toBe(1);
  });

  it('progress starts at 0% on a threshold', () => {
    const p = levelProgress(xpForLevel(3));
    expect(p.level).toBe(3);
    expect(p.inLevel).toBe(0);
    expect(p.percent).toBe(0);
  });
});

import { describe, it, expect } from 'vitest';
import { readyChallengeCount, challengeBadgeLabel } from './challengeBadge';

const c = (progress: number, target: number, claimed = false) => ({ progress, target, claimed });

describe('pastille des defis', () => {
  it('compte les defis reussis pas encore encaisses', () => {
    expect(readyChallengeCount({ daily: [c(3, 3), c(1, 3), c(5, 5, true)], weeklies: [c(10, 10)] })).toBe(2);
  });
  it("utilise l'ancien champ weekly si weeklies manque", () => {
    expect(readyChallengeCount({ daily: [], weekly: c(2, 2) })).toBe(1);
    expect(readyChallengeCount(null)).toBe(0);
  });
  it('affiche 9+ au-dela de 9', () => {
    expect(challengeBadgeLabel(1)).toBe('1');
    expect(challengeBadgeLabel(9)).toBe('9');
    expect(challengeBadgeLabel(12)).toBe('9+');
  });
});

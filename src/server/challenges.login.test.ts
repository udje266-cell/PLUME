import { describe, it, expect, vi } from 'vitest';

vi.mock('./prisma', () => ({ prisma: { loginDay: { count: vi.fn(async (args: any) => (args.where.day.gte === '2026-12-14' ? 3 : 1)) } } }));

import { activeChallenges, challengeProgress, LOGIN_DAILY, LOGIN_WEEKLY } from './challenges';

const NOW = Date.UTC(2026, 11, 15, 7, 0); // mardi 15/12/2026

describe('defis de connexion', () => {
  it('sont toujours presents, en plus des defis tires au sort', () => {
    const { daily, weekly } = activeChallenges(NOW, false);
    expect(daily[0].id).toBe('login_day');
    expect(daily).toHaveLength(6);
    expect(weekly[weekly.length - 1].id).toBe('login_week');
    expect(weekly[0].id.startsWith('w_')).toBe(true);
  });
  it('comptent les jours depuis le debut du jour ou de la semaine (lundi)', async () => {
    expect(await challengeProgress('u1', LOGIN_DAILY, NOW)).toBe(1);
    expect(await challengeProgress('u1', LOGIN_WEEKLY, NOW)).toBe(3);
  });
});

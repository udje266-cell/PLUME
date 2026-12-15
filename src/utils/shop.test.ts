import { describe, it, expect } from 'vitest';
import { SHOP_ITEMS, isOnSale, featuredRotation, weekEndsAt } from './shopCatalog';
import { activeChallenges, monthlyChallengeTotal, monthlyUnlocked, DAILY_COUNT, DAILY_POOL, WEEKLY_POOL } from '../server/challenges';

describe('boutique', () => {
  it('ne met en vente que la rotation de la semaine pour les articles limites', () => {
    const now = Date.UTC(2026, 11, 10);
    const rot = featuredRotation(now);
    for (const item of SHOP_ITEMS) {
      if (item.granted || item.retired) expect(isOnSale(item, now)).toBe(false);
      else if (item.rotation === undefined) expect(isOnSale(item, now)).toBe(true);
      else expect(isOnSale(item, now)).toBe(item.rotation === rot);
    }
  });

  it('change de rotation chaque semaine et termine la semaine le lundi suivant', () => {
    const now = Date.UTC(2026, 11, 10);
    expect(featuredRotation(now + 7 * 86_400_000)).not.toBe(featuredRotation(now));
    expect(new Date(weekEndsAt(now)).getUTCDay()).toBe(1);
  });

  it('tous les articles ont un prix eleve et des packs coherents', () => {
    for (const item of SHOP_ITEMS) {
      if (!item.granted) expect(item.price).toBeGreaterThanOrEqual(1200);
      for (const c of item.contents || []) expect(SHOP_ITEMS.some((i) => i.id === c)).toBe(true);
    }
  });
});

describe('defis', () => {
  it('tire 3 defis du jour identiques pour tous, sans ecriture pour les lecteurs', () => {
    const now = Date.UTC(2026, 11, 10, 15);
    const a = activeChallenges(now, true);
    const b = activeChallenges(now + 3600_000, true);
    expect(a.daily).toHaveLength(DAILY_COUNT + 1); // + connexion du jour
    expect(a.daily.map((c) => c.id)).toEqual(b.daily.map((c) => c.id));
    for (let d = 0; d < 30; d++) {
      const r = activeChallenges(now + d * 86_400_000, false);
      expect(r.daily.some((c) => c.writer)).toBe(false);
      expect(r.weekly.some((c) => c.writer)).toBe(false);
      expect(r.weekly).toHaveLength(11); // + connexion de la semaine
    }
  });

  it('exige PLUS de la moitie des defis du mois', () => {
    const total = monthlyChallengeTotal(2026, 11); // decembre 2026
    expect(total).toBe(31 * DAILY_COUNT + 4 * 10);
    expect(monthlyUnlocked(Math.floor(total / 2), total)).toBe(false);
    expect(monthlyUnlocked(Math.floor(total / 2) + 1, total)).toBe(true);
  });
});

describe('defis : quantite et recompenses', () => {
  it('donne 5 defis du jour et 10 de la semaine (plus la connexion), 40 Plumes par jour et 140 par semaine', () => {
    const r = activeChallenges(Date.UTC(2026, 11, 10), true);
    expect(r.daily).toHaveLength(6);
    expect(r.weekly).toHaveLength(11);
    for (const d of DAILY_POOL) expect(d.reward).toBe(40);
    for (const w of WEEKLY_POOL) expect(w.reward).toBe(140);
  });
});

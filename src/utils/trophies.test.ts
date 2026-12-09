import { describe, it, expect } from 'vitest';
import { INITIAL_STATS } from './achievements';
import { computeTrophies, evaluateTrophy, nearestTrophies, newlyReachedTiers, tierCount, tiersFor, trophyTitleById, TROPHY_DEFS } from './trophies';

const def = (key: string) => TROPHY_DEFS.find((d) => d.key === key)!;

describe('trophees a paliers', () => {
  it('un nouveau compte n a aucun palier', () => {
    const list = computeTrophies(INITIAL_STATS);
    expect(list.every((t) => t.tier === null)).toBe(true);
    expect(tierCount(list).reached).toBe(0);
  });

  it('attribue bronze, argent puis or selon les seuils', () => {
    expect(evaluateTrophy(def('pageEater'), { chaptersRead: 9 }).tier).toBe(null);
    expect(evaluateTrophy(def('pageEater'), { chaptersRead: 10 }).tier).toBe('bronze');
    expect(evaluateTrophy(def('pageEater'), { chaptersRead: 60 }).tier).toBe('silver');
    const gold = evaluateTrophy(def('pageEater'), { chaptersRead: 500 });
    expect(gold.tier).toBe('gold');
    expect(gold.nextTier).toBe(null);
    expect(gold.progress).toBe(1);
  });

  it('calcule la progression vers le palier suivant', () => {
    const t = evaluateTrophy(def('pageEater'), { chaptersRead: 30 }); // entre 10 et 50
    expect(t.nextTier).toBe('silver');
    expect(t.target).toBe(50);
    expect(t.progress).toBeCloseTo(0.5);
  });

  it('un trophee a un seul palier est en or', () => {
    expect(tiersFor(1)).toEqual(['gold']);
    expect(evaluateTrophy(def('firstPage'), { chaptersRead: 1 }).tier).toBe('gold');
  });

  it('l administrateur a tout debloque', () => {
    expect(computeTrophies(INITIAL_STATS, true).every((t) => t.tier === 'gold')).toBe(true);
  });

  it('detecte les paliers nouvellement atteints', () => {
    const up = newlyReachedTiers({ ...INITIAL_STATS, chaptersRead: 9 }, { ...INITIAL_STATS, chaptersRead: 10 });
    expect(up.map((t) => `${t.key}:${t.tier}`)).toEqual(['pageEater:bronze']);
    expect(newlyReachedTiers({ ...INITIAL_STATS, chaptersRead: 12 }, { ...INITIAL_STATS, chaptersRead: 13 })).toEqual([]);
  });

  it('propose d abord les trophees les plus avances', () => {
    const list = computeTrophies({ ...INITIAL_STATS, chaptersRead: 45, likesGiven: 1 });
    expect(nearestTrophies(list, 1)[0].key).toBe('pageEater');
  });

  it('garde le titre enregistre pour une ancienne vitrine', () => {
    expect(trophyTitleById('reader_4', 'Ancien titre')).toBe('Ancien titre');
    expect(trophyTitleById('t_inconnu', 'X')).toBe('X');
  });
});

import { takeTiersToAnnounce, markTrophiesSeen } from './trophies';

describe('annonce unique des paliers', () => {
  it('n annonce jamais deux fois le meme palier', () => {
    const uid = `u_${Math.random()}`;
    // 1er passage : initialisation silencieuse
    expect(takeTiersToAnnounce(uid, computeTrophies({ ...INITIAL_STATS }))).toEqual([]);
    const up = takeTiersToAnnounce(uid, computeTrophies({ ...INITIAL_STATS, chaptersRead: 10 }));
    expect(up.map((t) => t.key)).toEqual(['firstPage', 'pageEater']);
    // les stats redescendent puis remontent : aucune nouvelle annonce
    takeTiersToAnnounce(uid, computeTrophies({ ...INITIAL_STATS, chaptersRead: 3 }));
    expect(takeTiersToAnnounce(uid, computeTrophies({ ...INITIAL_STATS, chaptersRead: 10 }))).toEqual([]);
    // palier superieur : annonce
    expect(takeTiersToAnnounce(uid, computeTrophies({ ...INITIAL_STATS, chaptersRead: 50 })).map((t) => `${t.key}:${t.tier}`)).toEqual(['pageEater:silver']);
  });

  it('ce qui a deja ete affiche n est pas annonce', () => {
    const uid = `v_${Math.random()}`;
    markTrophiesSeen(uid, computeTrophies({ ...INITIAL_STATS, chaptersRead: 10 }));
    expect(takeTiersToAnnounce(uid, computeTrophies({ ...INITIAL_STATS, chaptersRead: 12 }))).toEqual([]);
  });
});

import { takeNewBanners, isBannerUnlocked, COMMENT_BANNERS } from './commentBanners';

describe('bannieres de commentaire', () => {
  it('debloque selon le palier requis et n annonce qu une fois', () => {
    const uid = `b_${Math.random()}`;
    expect(takeNewBanners(uid, computeTrophies({ ...INITIAL_STATS }), false)).toEqual([]);
    const fresh = takeNewBanners(uid, computeTrophies({ ...INITIAL_STATS, likesGiven: 5 }), false);
    expect(fresh.map((b) => b.id)).toEqual(['stardust']);
    expect(takeNewBanners(uid, computeTrophies({ ...INITIAL_STATS, likesGiven: 6 }), false)).toEqual([]);
  });
  it('la couronne exige une legende', () => {
    const crown = COMMENT_BANNERS.find((b) => b.id === 'crown')!;
    expect(isBannerUnlocked(crown, [], false)).toBe(false);
    expect(isBannerUnlocked(crown, [], true)).toBe(true);
  });
});

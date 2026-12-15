import { describe, expect, it } from 'vitest';
import { dawnPackMessage, DAWN_PACK_MARKER } from './dawnPack';
import { DAWN_PACK, SHOP_ITEM_BY_ID, isOnSale } from '../utils/shopCatalog';
import { READER_THEMES, PREMIUM_READER_THEMES, THEME_ORDER, themeBackground } from '../utils/readerPrefs';
import { COMMENT_BANNER_IDS } from '../utils/commentBanners';

describe('pack Premiere aube', () => {
  it('contient 5 objets offerts, jamais en vente', () => {
    expect(DAWN_PACK).toHaveLength(5);
    expect(DAWN_PACK).toContain(DAWN_PACK_MARKER);
    for (const id of DAWN_PACK) {
      const item = SHOP_ITEM_BY_ID.get(id);
      expect(item?.granted).toBe(true);
      expect(isOnSale(item!, Date.now())).toBe(false);
    }
  });

  it('ajoute la liseuse et la banniere', () => {
    expect(THEME_ORDER).toContain('dawn');
    expect(PREMIUM_READER_THEMES.dawn).toBe('theme_dawn');
    expect(themeBackground(READER_THEMES.dawn)).toContain('linear-gradient');
    expect(COMMENT_BANNER_IDS).toContain('banner_dawn');
  });

  it('ecrit le message dans la langue du destinataire', () => {
    const fr = dawnPackMessage('Ama', 'fr');
    expect(fr).toContain('Bonjour Ama');
    expect(fr).toContain('Paramètres > Récompenses');
    expect(dawnPackMessage('Ama', 'en-US')).toContain('Settings > Rewards');
    expect(dawnPackMessage('Ama', 'de')).toContain('Einstellungen > Belohnungen');
    // Langue inconnue ou absente : francais.
    expect(dawnPackMessage('Ama', 'ja')).toContain('Paramètres > Récompenses');
    expect(dawnPackMessage('Ama', null)).toContain('Bonjour Ama');
  });
});

import { afterAll, describe, expect, test } from 'vitest';
import i18n from './index';
import { formatCount, formatDate, formatNumber, formatRelative } from './format';

describe('formats localisés', () => {
  afterAll(async () => { await i18n.changeLanguage('fr'); });

  test('formatNumber suit la langue active', async () => {
    await i18n.changeLanguage('en');
    expect(formatNumber(1234.5)).toBe('1,234.5');
    await i18n.changeLanguage('de');
    expect(formatNumber(1234.5)).toBe('1.234,5');
  });

  test('formatCount : entier groupe puis notation compacte (fr)', async () => {
    await i18n.changeLanguage('fr');
    const plain = (s: string) => s.replace(/\s/g, ' ');
    expect(plain(formatCount(5926))).toBe('5 926');
    expect(plain(formatCount(37_900))).toBe('37,9 k');
    expect(plain(formatCount(306_300))).toBe('306,3 k');
    expect(formatCount(-3)).toBe('0');
  });

  test('formatDate renvoie une chaîne vide pour une date invalide', () => {
    expect(formatDate('pas une date')).toBe('');
  });

  test('formatRelative exprime un écart passé', async () => {
    await i18n.changeLanguage('en');
    const now = new Date('2026-01-10T12:00:00Z');
    expect(formatRelative(new Date('2026-01-08T12:00:00Z'), now)).toBe('2 days ago');
  });

  test('les traductions sont chargées hors ligne (statique)', async () => {
    await i18n.changeLanguage('es');
    expect(i18n.t('common:cancel')).toBe('Cancelar');
  });
});

import { afterAll, describe, expect, test } from 'vitest';
import i18n from './index';
import { formatDate, formatNumber, formatRelative } from './format';

describe('formats localisés', () => {
  afterAll(async () => { await i18n.changeLanguage('fr'); });

  test('formatNumber suit la langue active', async () => {
    await i18n.changeLanguage('en');
    expect(formatNumber(1234.5)).toBe('1,234.5');
    await i18n.changeLanguage('de');
    expect(formatNumber(1234.5)).toBe('1.234,5');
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

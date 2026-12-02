import { describe, expect, it } from 'vitest';
import i18n from '../i18n';
import { notificationText } from './notificationText';

describe('notificationText', () => {
  it('translates a notification with params in the active language', async () => {
    await i18n.changeLanguage('en');
    const r = notificationText({ title: 'Nouvel abonné', message: '…', params: { key: 'follow', vars: { actor: 'Lina' } } });
    expect(r).toEqual({ title: 'New follower', message: '@Lina started following you.' });
    await i18n.changeLanguage('ar');
    expect(notificationText({ params: { key: 'like', vars: {} } }).title).toBe('إعجاب جديد');
  });

  it('falls back to the stored text for old notifications or unknown keys', async () => {
    await i18n.changeLanguage('en');
    expect(notificationText({ title: 'Ancien', message: 'texte' })).toEqual({ title: 'Ancien', message: 'texte' });
    expect(notificationText({ title: 'T', message: 'M', params: { key: 'unknownKey', vars: {} } })).toEqual({ title: 'T', message: 'M' });
    await i18n.changeLanguage('fr');
  });
});

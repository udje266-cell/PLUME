import { describe, expect, it } from 'vitest';
import {
  matchNotificationLocale, notificationContent, pushTextFor, readNotificationParams, renderNotification,
} from './notificationTemplates';

describe('notificationTemplates', () => {
  it('renders the French template with interpolated vars', () => {
    const r = renderNotification('newStory', { actor: 'Lina', story: 'Brume' }, 'fr');
    expect(r.title).toBe('Nouvelle œuvre 🪶');
    expect(r.body).toBe('Lina vient de publier « Brume ».');
  });

  it('renders in the recipient language and falls back to French for unknown locales', () => {
    expect(renderNotification('follow', { actor: 'Lina' }, 'en-US').body).toBe('@Lina started following you.');
    expect(renderNotification('follow', { actor: 'Lina' }, 'xx').title).toBe('Nouvel abonné');
    expect(renderNotification('follow', { actor: 'Lina' }, null).title).toBe('Nouvel abonné');
  });

  it('parses Accept-Language style values', () => {
    expect(matchNotificationLocale('pt-BR,pt;q=0.9')).toBe('pt');
    expect(matchNotificationLocale('zz, ar;q=0.5')).toBe('ar');
    expect(matchNotificationLocale('')).toBeNull();
    expect(matchNotificationLocale(42)).toBeNull();
  });

  it('builds stored content with French text and params', () => {
    const c = notificationContent('like', { actor: 'Bob', story: 'X' });
    expect(c.title).toBe('Nouveau like');
    expect(c.params).toEqual({ key: 'like', vars: { actor: 'Bob', story: 'X' } });
  });

  it('localizes push text from params and falls back on stored text', () => {
    const stored = notificationContent('groupMention', { actor: 'Ana', group: 'Club', preview: 'salut' });
    expect(pushTextFor(stored, 'de')).toEqual({ title: '💬 Erwähnung · Club', body: 'Ana hat dich erwähnt: salut' });
    expect(pushTextFor({ title: 'Ancien', message: 'texte', params: null }, 'en')).toEqual({ title: 'Ancien', body: 'texte' });
    expect(readNotificationParams({ key: 'nope', vars: {} })).toBeNull();
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import i18n from '../i18n';
import { CHAT_SHARE_PREFIX, encodeChatShare, isEditableChatText } from './chatContent';
import { messagePreview } from './inbox';

const photo = { kind: 'photo' as const, url: 'https://res.cloudinary.com/plume/image/upload/v1/photo.jpg', name: 'Photo.jpg', size: 1024 };

describe('apercu des pieces jointes dans la liste des discussions', () => {
  beforeAll(async () => { await i18n.changeLanguage('en'); });
  afterAll(async () => { await i18n.changeLanguage('fr'); });

  it('traduit le livre partage, la photo et la piece jointe invalide', () => {
    expect(messagePreview({ content: encodeChatShare({ kind: 'book', storyId: 'abc' }) })).toBe('📖 Shared book');
    expect(messagePreview({ content: encodeChatShare(photo) })).toBe('📷 Photo');
    expect(messagePreview({ content: CHAT_SHARE_PREFIX + '{}' })).toBe('Attachment unavailable');
  });

  it('garde le nom du document partage', () => {
    const file = { ...photo, kind: 'file' as const, url: 'https://res.cloudinary.com/plume/raw/upload/v1/notes.txt', name: 'notes.txt' };
    expect(messagePreview({ content: encodeChatShare(file) })).toBe('📎 notes.txt');
  });
});

describe('isEditableChatText', () => {
  it('accepte un message texte, y compris avec spoiler', () => {
    expect(isEditableChatText('Bonjour')).toBe(true);
    expect(isEditableChatText('La fin : ||secret||')).toBe(true);
  });

  it('refuse sondage, note vocale, sticker, piece jointe et contenu vide', () => {
    for (const content of ['[poll]{"q":"?","o":["a","b"]}', '[🎙️ Note Vocale - 0:05|https://x]', '[sticker]🔥', encodeChatShare(photo), '']) {
      expect(isEditableChatText(content)).toBe(false);
    }
  });
});

import { mergeIncomingGroupMessage } from './groupMessages';
import { conversationsNeedingOlderPreview } from './inbox';
import { olderMessagesCursor } from '../server/chat';
import type { Conversation, GroupMessage } from '../types';

const gm = (id: string, extra = {}) => ({ id, groupId: 'g', senderId: 'me', content: id, date: '2026-12-01T10:00:00Z', ...extra } as GroupMessage);

describe('mergeIncomingGroupMessage', () => {
  it('remplace le message optimiste a sa place grace au clientId', () => {
    const next = mergeIncomingGroupMessage([gm('a'), gm('tmp1'), gm('b')], { ...gm('real1'), clientId: 'tmp1' });
    expect(next.map(m => m.id)).toEqual(['a', 'real1', 'b']);
    expect(next[1]).not.toHaveProperty('clientId');
  });

  it('ajoute le message venu d un autre appareil du meme compte', () => {
    expect(mergeIncomingGroupMessage([gm('a')], { ...gm('real2'), clientId: 'tmp-autre' }).map(m => m.id)).toEqual(['a', 'real2']);
  });

  it('ne duplique pas quand socket et reponse du POST arrivent tous les deux', () => {
    const afterSocket = mergeIncomingGroupMessage([gm('tmp1')], { ...gm('real1'), clientId: 'tmp1' });
    const afterPost = mergeIncomingGroupMessage(afterSocket, { ...gm('real1'), clientId: 'tmp1' });
    expect(afterPost.map(m => m.id)).toEqual(['real1']);
    const postFirst = mergeIncomingGroupMessage([gm('real1'), gm('tmp1')], { ...gm('real1'), clientId: 'tmp1' });
    expect(postFirst.map(m => m.id)).toEqual(['real1']);
  });
});

describe('conversationsNeedingOlderPreview', () => {
  const conv = (id: string, ids: string[]) => ({ id, participants: [], messages: ids.map(m => ({ id: m, content: m })) } as unknown as Conversation);
  it('signale une conversation dont tous les messages charges sont masques pour moi', () => {
    expect(conversationsNeedingOlderPreview([conv('c1', ['m1']), conv('c2', ['m2'])], new Set(['m1']))).toEqual(['c1']);
  });
  it('s arrete quand l historique est complet ou la conversation vide', () => {
    expect(conversationsNeedingOlderPreview([conv('c1', ['m1']), conv('c3', [])], new Set(['m1']), { c1: false })).toEqual([]);
  });
});

describe('olderMessagesCursor', () => {
  it('utilise le couple (createdAt, id) pour ne sauter aucun message de meme date', () => {
    const date = new Date('2026-12-01T10:00:00.000Z');
    expect(olderMessagesCursor('2026-12-01T10:00:00.000Z', 'm5')).toEqual({ OR: [{ createdAt: { lt: date } }, { createdAt: date, id: { lt: 'm5' } }] });
  });
  it('reste compatible sans id et ignore une date invalide', () => {
    expect(olderMessagesCursor('2026-12-01T10:00:00.000Z', undefined)).toEqual({ createdAt: { lt: new Date('2026-12-01T10:00:00.000Z') } });
    expect(olderMessagesCursor('nope', 'x')).toEqual({});
    expect(olderMessagesCursor(undefined, 'x')).toEqual({});
  });
});

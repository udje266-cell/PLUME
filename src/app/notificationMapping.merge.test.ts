import { describe, it, expect } from 'vitest';
import { mergeNotificationReads } from './notificationMapping';
import type { AppNotification } from '../types';

const n = (id: string, read: boolean) => ({ id, read, type: 'like', targetUserId: 'u1', actorId: 'a', actorName: 'A', createdAt: '2026-12-15T00:00:00Z' } as unknown as AppNotification);

describe('mergeNotificationReads', () => {
  it('garde « lu » une notification marquee lue localement et la renvoie au serveur', () => {
    const { merged, resendIds } = mergeNotificationReads([n('x', false), n('y', false)], [n('x', true), n('y', false)]);
    expect(merged.map((m) => m.read)).toEqual([true, false]);
    expect(resendIds).toEqual(['x']);
  });

  it('ne remet jamais en non lu ce que le serveur dit lu', () => {
    const { merged, resendIds } = mergeNotificationReads([n('x', true)], [n('x', false)]);
    expect(merged[0].read).toBe(true);
    expect(resendIds).toEqual([]);
  });

  it('accepte les nouvelles notifications du serveur telles quelles', () => {
    const { merged, resendIds } = mergeNotificationReads([n('z', false)], []);
    expect(merged[0].read).toBe(false);
    expect(resendIds).toEqual([]);
  });
});

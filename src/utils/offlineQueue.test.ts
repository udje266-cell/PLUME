import { describe, it, expect, beforeEach, vi } from 'vitest';

function installStorage() {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
  });
}

describe('offlineQueue par compte', () => {
  beforeEach(() => { vi.resetModules(); installStorage(); });

  it("n'enfile rien sans compte", async () => {
    const q = await import('./offlineQueue');
    q.enqueueAction({ method: 'POST', path: '/api/x' });
    q.setQueueOwner('u1');
    expect(q.queueLength()).toBe(0);
  });

  it('purge les actions des autres comptes au changement de compte', async () => {
    const q = await import('./offlineQueue');
    q.setQueueOwner('u1');
    q.enqueueAction({ method: 'POST', path: '/api/a' });
    expect(q.queueLength()).toBe(1);
    q.setQueueOwner('u2');
    expect(q.queueLength()).toBe(0);
    q.setQueueOwner('u1');
    expect(q.queueLength()).toBe(0);
  });

  it('vide la file a la deconnexion', async () => {
    const q = await import('./offlineQueue');
    q.setQueueOwner('u1');
    q.enqueueAction({ method: 'POST', path: '/api/a' });
    q.clearQueue();
    q.setQueueOwner('u1');
    expect(q.queueLength()).toBe(0);
  });

  it('ne rejoue que les actions du compte courant', async () => {
    const q = await import('./offlineQueue');
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    q.setQueueOwner('u1');
    q.enqueueAction({ method: 'POST', path: '/api/mine' });
    expect(q.actionsForUser([{ id: '1', method: 'POST', path: '/x', userId: 'u2', ts: 0 }], 'u1')).toEqual([]);
    await q.flushQueue();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/mine');
    expect(q.queueLength()).toBe(0);
  });

  it('abandonne une action refusee (403) mais garde une session expiree (401)', async () => {
    const q = await import('./offlineQueue');
    q.setQueueOwner('u1');
    q.enqueueAction({ method: 'POST', path: '/api/refuse' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }));
    await q.flushQueue();
    expect(q.queueLength()).toBe(0);
    q.enqueueAction({ method: 'POST', path: '/api/expire' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    await q.flushQueue();
    expect(q.queueLength()).toBe(1);
  });
});

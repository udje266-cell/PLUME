import { describe, it, expect } from 'vitest';
import { readBootCache, writeBootCache, clearBootCache, toCachedStory, retryDelayMs, BOOT_CACHE_MAX_AGE_MS } from './bootCache';
import type { Story } from '../types';

function memoryStore(failOnSet = false) {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { if (failOnSet) throw new Error('quota'); m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    size: () => m.size,
  };
}

describe('bootCache', () => {
  it('returns what was written', () => {
    const kv = memoryStore();
    writeBootCache('users', [{ id: 'u1' }], 1000, kv);
    expect(readBootCache('users', 2000, kv)).toEqual([{ id: 'u1' }]);
  });

  it('returns null when nothing is cached', () => {
    expect(readBootCache('stories', 0, memoryStore())).toBeNull();
  });

  it('ignores an expired cache', () => {
    const kv = memoryStore();
    writeBootCache('stories', [1], 0, kv);
    expect(readBootCache('stories', BOOT_CACHE_MAX_AGE_MS + 1, kv)).toBeNull();
  });

  it('ignores corrupted JSON', () => {
    const kv = memoryStore();
    kv.setItem('plume_boot_comments', '{oops');
    expect(readBootCache('comments', 0, kv)).toBeNull();
  });

  it('does not throw when the quota is exceeded', () => {
    expect(() => writeBootCache('stories', [1], 0, memoryStore(true))).not.toThrow();
  });

  it('clears every resource', () => {
    const kv = memoryStore();
    writeBootCache('stories', [1], 0, kv);
    writeBootCache('users', [1], 0, kv);
    clearBootCache(kv);
    expect(kv.size()).toBe(0);
  });

  it('strips chapter text from cached stories', () => {
    const s = { id: 's', title: 't', chapters: [{ id: 'c', title: 'c', content: 'long text' }] } as unknown as Story;
    const cached = toCachedStory(s);
    expect(cached.contentLoaded).toBe(false);
    expect(cached.chapters[0].content).toBe('');
    expect(s.chapters[0].content).toBe('long text');
  });

  it('backs off exponentially up to 30 s', () => {
    expect(retryDelayMs(0)).toBe(1000);
    expect(retryDelayMs(2)).toBe(4000);
    expect(retryDelayMs(10)).toBe(30_000);
  });
});

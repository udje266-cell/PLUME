import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PIPER_CACHE, downloadFiles, isCached, readCached } from './cache';

// Cache API minimale en memoire.
function fakeCaches() {
  const store = new Map<string, Response>();
  const cache = {
    match: async (u: string) => store.get(u)?.clone(),
    put: async (u: string, r: Response) => { store.set(u, r); },
    delete: async (u: string) => store.delete(u),
  };
  return { store, api: { open: vi.fn(async () => cache) } };
}

function bodyResponse(bytes: number) {
  return new Response(new Uint8Array(bytes), { status: 200, headers: { 'Content-Type': 'application/octet-stream' } });
}

describe('piper cache', () => {
  let fc: ReturnType<typeof fakeCaches>;
  beforeEach(() => { fc = fakeCaches(); vi.stubGlobal('caches', fc.api); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('downloads once, then serves from the cache without network', async () => {
    // Arrange
    const fetchMock = vi.fn(async () => bodyResponse(10));
    vi.stubGlobal('fetch', fetchMock);
    const files = [{ url: 'https://x/a.onnx', sizeBytes: 10 }];
    const progress: number[] = [];

    // Act
    await downloadFiles(files, (p) => progress.push(p.loaded));
    await downloadFiles(files);

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await isCached('https://x/a.onnx')).toBe(true);
    expect((await readCached('https://x/a.onnx'))?.byteLength).toBe(10);
    expect(progress.at(-1)).toBe(10);
    expect(fc.api.open).toHaveBeenCalledWith(PIPER_CACHE);
  });

  it('writes nothing when the download is cancelled', async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    vi.stubGlobal('fetch', vi.fn(async () => bodyResponse(10)));
    await expect(downloadFiles([{ url: 'https://x/b.onnx', sizeBytes: 10 }], undefined, ctrl.signal)).rejects.toThrow();
    expect(await isCached('https://x/b.onnx')).toBe(false);
  });

  it('fails on HTTP errors without caching', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 404 })));
    await expect(downloadFiles([{ url: 'https://x/c.onnx', sizeBytes: 1 }])).rejects.toThrow('download 404');
    expect(fc.store.size).toBe(0);
  });
});

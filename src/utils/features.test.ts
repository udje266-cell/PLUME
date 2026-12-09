import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FEATURES, getCachedFeatures, loadFeatures, resetFeaturesCache, serverVoicesUnlocked } from './features';

const okResponse = (body: unknown) => ({ ok: true, status: 200, json: () => Promise.resolve(body) });

describe('features', () => {
  afterEach(() => {
    resetFeaturesCache();
    vi.unstubAllGlobals();
  });

  it('returns all-false defaults before any load', () => {
    expect(getCachedFeatures()).toEqual(DEFAULT_FEATURES);
    expect(Object.values(DEFAULT_FEATURES).every((v) => v === false)).toBe(true);
  });

  it('falls back to defaults when fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await loadFeatures()).toEqual(DEFAULT_FEATURES);
  });

  it('falls back to defaults on HTTP error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500, json: () => Promise.resolve({}) }));
    expect(await loadFeatures()).toEqual(DEFAULT_FEATURES);
  });

  it('only accepts strict true values', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse({ aiAssist: 'true', aiTranslation: true, neuralVoice: 1 })));
    expect(await loadFeatures()).toEqual({ aiAssist: false, aiTranslation: true, aiReco: false, neuralVoice: false, naturalVoice: false, googleVoice: false, serverVoices: false, calls: false });
  });

  it('caches the result and fetches only once', async () => {
    const fetchMock = vi.fn().mockResolvedValue(okResponse({ aiAssist: true, aiTranslation: false, aiReco: true, neuralVoice: true, serverVoices: true }));
    vi.stubGlobal('fetch', fetchMock);
    const [a, b] = await Promise.all([loadFeatures(), loadFeatures()]);
    const c = await loadFeatures();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    expect(c).toEqual({ aiAssist: true, aiTranslation: false, aiReco: true, neuralVoice: true, naturalVoice: true, googleVoice: false, serverVoices: true, calls: false });
    expect(getCachedFeatures()).toEqual(c);
  });

  it('retries after a failure (errors are not cached)', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(okResponse({ aiReco: true }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await loadFeatures()).toEqual(DEFAULT_FEATURES);
    expect((await loadFeatures()).aiReco).toBe(true);
  });

  it('locks every server voice unless serverVoices is true', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse({ neuralVoice: true, naturalVoice: true, googleVoice: true })));
    const f = await loadFeatures();
    expect(f).toMatchObject({ serverVoices: false, naturalVoice: false, neuralVoice: false, googleVoice: false });
    expect(serverVoicesUnlocked()).toBe(false);
  });

  it('unlocks server voices when the server enables them', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse({ serverVoices: true, googleVoice: true, naturalVoice: true })));
    expect(await loadFeatures()).toMatchObject({ serverVoices: true, googleVoice: true, naturalVoice: true });
    expect(serverVoicesUnlocked()).toBe(true);
  });
});

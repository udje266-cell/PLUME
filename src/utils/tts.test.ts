import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('@capacitor-community/text-to-speech', () => ({ TextToSpeech: { stop: vi.fn(), speak: vi.fn() } }));

import { speakNeural, ttsCancel } from './tts';

describe('speakNeural / ttsCancel', () => {
  let resolveFetch: (r: unknown) => void;
  let signal: AbortSignal | undefined;
  const play = vi.fn(() => Promise.resolve());

  beforeEach(() => {
    play.mockClear();
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => {
      signal = init.signal ?? undefined;
      return new Promise((res) => { resolveFetch = res; });
    }));
    vi.stubGlobal('Audio', class { src = ''; muted = false; playbackRate = 1; onended: unknown; onerror: unknown; play = play; pause() {} load() {} });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('aborts the in-flight request and never plays a late response after cancel', async () => {
    // Arrange
    const onend = vi.fn();
    const onerror = vi.fn();
    speakNeural('Bonjour', { onend, onerror });

    // Act
    ttsCancel();
    resolveFetch({ ok: true, status: 200, blob: async () => new Blob(['x']) });
    await new Promise((r) => setTimeout(r, 0));

    // Assert
    expect(signal?.aborted).toBe(true);
    expect(play).not.toHaveBeenCalled();
    expect(onend).not.toHaveBeenCalled();
    expect(onerror).not.toHaveBeenCalled();
  });

  it('plays the audio when the session is still active', async () => {
    // Arrange
    speakNeural('Bonjour', {});

    // Act
    resolveFetch({ ok: true, status: 200, blob: async () => new Blob(['x']) });
    await new Promise((r) => setTimeout(r, 0));

    // Assert
    expect(play).toHaveBeenCalledTimes(1);
  });
});

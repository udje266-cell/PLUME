import { describe, it, expect, vi } from 'vitest';
import {
  splitForTts, pickGoogleVoice, normalizeTtsLang, normalizeGender, createGoogleTts, monthKey,
  parseMonthlyLimit, GOOGLE_VOICES, TTS_LANGS, type TtsStore,
} from './googleTts';

function memoryStore(initialChars = 0): TtsStore & { audio: Map<string, Buffer>; chars: number } {
  const audio = new Map<string, Buffer>();
  const s = {
    audio,
    chars: initialChars,
    async getAudio(k: string) { return audio.get(k) ?? null; },
    async putAudio(k: string, _v: string, a: Buffer) { audio.set(k, a); },
    async getMonthlyChars() { return s.chars; },
    async addMonthlyChars(_p: string, _m: string, n: number) { s.chars += n; },
  };
  return s;
}

const okFetch = (bytes = 'AAEC') => vi.fn().mockResolvedValue({
  ok: true, status: 200, json: async () => ({ audioContent: bytes }), text: async () => '',
});

describe('splitForTts', () => {
  it('returns a single chunk for short text', () => {
    expect(splitForTts('Bonjour. Salut.')).toEqual(['Bonjour. Salut.']);
  });
  it('splits on sentence boundaries under the byte limit', () => {
    const text = Array.from({ length: 40 }, (_, i) => `Phrase numéro ${i} assez longue pour remplir.`).join(' ');
    const chunks = splitForTts(text, 200);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(Buffer.byteLength(c)).toBeLessThanOrEqual(200);
      expect(c.endsWith('.')).toBe(true);
    }
    expect(chunks.join(' ')).toBe(text);
  });
  it('hard-splits a sentence longer than the limit (multibyte safe)', () => {
    const text = 'é'.repeat(300);
    const chunks = splitForTts(text, 100);
    for (const c of chunks) expect(Buffer.byteLength(c)).toBeLessThanOrEqual(100);
    expect(chunks.join('')).toBe(text);
  });
  it('returns nothing for empty text', () => { expect(splitForTts('   ')).toEqual([]); });
});

describe('voice selection', () => {
  it('maps every supported language to both genders', () => {
    for (const l of TTS_LANGS) {
      expect(pickGoogleVoice(l, 'female').name).toMatch(new RegExp(`^${GOOGLE_VOICES[l].languageCode}-`));
      expect(pickGoogleVoice(l, 'male').name).not.toBe(pickGoogleVoice(l, 'female').name);
    }
  });
  it('uses pt-BR and ar-XA and the chirp family on demand', () => {
    expect(pickGoogleVoice('pt', 'female').languageCode).toBe('pt-BR');
    expect(pickGoogleVoice('ar', 'male').languageCode).toBe('ar-XA');
    expect(pickGoogleVoice('fr', 'male', 'chirp3hd').name).toContain('Chirp3-HD');
  });
  it('normalizes untrusted input', () => {
    expect(normalizeTtsLang('xx')).toBe('fr');
    expect(normalizeTtsLang('en-US')).toBe('en');
    expect(normalizeGender('robot')).toBe('female');
    expect(parseMonthlyLimit('')).toBe(900000);
    expect(parseMonthlyLimit('1000')).toBe(1000);
  });
});

describe('createGoogleTts', () => {
  const base = { apiKey: 'test-key', monthlyCharLimit: 1000, family: 'neural2' as const };

  it('synthesizes once then serves the cache (second reader = no Google call)', async () => {
    const store = memoryStore();
    const fetchImpl = okFetch();
    const tts = createGoogleTts({ ...base, store, fetchImpl });
    const a = await tts.synthesize('Bonjour le monde.', 'fr', 'female');
    const b = await tts.synthesize('Bonjour le monde.', 'fr', 'female');
    expect(a).toMatchObject({ status: 'ok', cache: 'miss' });
    expect(b).toMatchObject({ status: 'ok', cache: 'hit' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(store.chars).toBe('Bonjour le monde.'.length);
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.voice.name).toBe(GOOGLE_VOICES.fr.neural2.female);
  });

  it('caches separately per voice', async () => {
    const store = memoryStore();
    const fetchImpl = okFetch();
    const tts = createGoogleTts({ ...base, store, fetchImpl });
    await tts.synthesize('Texte.', 'fr', 'female');
    await tts.synthesize('Texte.', 'fr', 'male');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('concatenates MP3 chunks for long text', async () => {
    const store = memoryStore();
    const fetchImpl = okFetch(Buffer.from([1, 2]).toString('base64'));
    const tts = createGoogleTts({ ...base, monthlyCharLimit: 100000, store, fetchImpl });
    const text = Array.from({ length: 300 }, () => 'Une phrase assez longue pour le test.').join(' ');
    const r = await tts.synthesize(text, 'en', 'male');
    const calls = fetchImpl.mock.calls.length;
    expect(calls).toBeGreaterThan(1);
    expect(r.status === 'ok' && r.audio.length).toBe(2 * calls);
  });

  it('stops calling Google when the monthly quota would be exceeded', async () => {
    const store = memoryStore(995);
    const fetchImpl = okFetch();
    const tts = createGoogleTts({ ...base, store, fetchImpl });
    expect(await tts.synthesize('Dix caract.', 'fr', 'female')).toEqual({ status: 'quota' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('is disabled without key and throws on upstream errors', async () => {
    const store = memoryStore();
    expect(await createGoogleTts({ ...base, apiKey: '', store, fetchImpl: okFetch() }).synthesize('x', 'fr', 'male')).toEqual({ status: 'disabled' });
    const bad = vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}), text: async () => 'denied' });
    await expect(createGoogleTts({ ...base, store, fetchImpl: bad }).synthesize('x', 'fr', 'male')).rejects.toThrow('403');
    expect(store.chars).toBe(0);
    expect(store.audio.size).toBe(0);
  });

  it('monthKey is AAAA-MM', () => { expect(monthKey(new Date('2026-12-03T10:00:00Z'))).toBe('2026-12'); });
});

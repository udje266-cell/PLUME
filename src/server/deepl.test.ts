import { describe, it, expect } from 'vitest';
import { batchTexts, createDeepLClient, deeplBaseUrl, deeplSourceCode, deeplTargetCode, looksLikeHtml, DeepLError } from './deepl';

function fakeFetch(handler: (body: any, url: string, headers: Record<string, string>) => { status: number; json?: any; text?: string }) {
  const calls: any[] = [];
  const impl = async (url: string, init: any) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body, headers: init.headers });
    const r = handler(body, url, init.headers);
    return { ok: r.status < 400, status: r.status, json: async () => r.json, text: async () => r.text ?? '' };
  };
  return { impl, calls };
}

describe('deepl', () => {
  it('codes de langue', () => {
    expect(deeplTargetCode('en')).toBe('EN-US');
    expect(deeplTargetCode('pt')).toBe('PT-BR');
    expect(deeplTargetCode('ar')).toBe('AR');
    expect(deeplSourceCode('fr')).toBe('FR');
    expect(deeplSourceCode('')).toBeUndefined();
  });
  it('compte gratuit ou payant selon la cle', () => {
    expect(deeplBaseUrl('abc:fx')).toBe('https://api-free.deepl.com');
    expect(deeplBaseUrl('abc')).toBe('https://api.deepl.com');
  });
  it('detecte le HTML', () => {
    expect(looksLikeHtml('<p>Bonjour</p>')).toBe(true);
    expect(looksLikeHtml('3 < 4 et 5 > 2')).toBe(false);
  });
  it('decoupe en lots', () => {
    expect(batchTexts(['a', 'b', 'c'], 2)).toEqual([['a', 'b'], ['c']]);
    expect(batchTexts(['aaa', 'bbb', 'c'], 50, 5)).toEqual([['aaa'], ['bbb', 'c']]);
  });
  it('traduit en gardant l ordre, sur plusieurs requetes', async () => {
    const { impl, calls } = fakeFetch((body) => ({ status: 200, json: { translations: body.text.map((t: string) => ({ text: t.toUpperCase() })) } }));
    const client = createDeepLClient('k:fx', impl as any);
    const texts = Array.from({ length: 60 }, (_, i) => `t${i}`);
    const out = await client.translate(texts, 'fr', 'en', { html: true });
    expect(out).toEqual(texts.map((t) => t.toUpperCase()));
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe('https://api-free.deepl.com/v2/translate');
    expect(calls[0].headers.Authorization).toBe('DeepL-Auth-Key k:fx');
    expect(calls[0].body).toMatchObject({ target_lang: 'EN-US', source_lang: 'FR', tag_handling: 'html' });
  });
  it('quota epuise : erreur 456 reconnue', async () => {
    const { impl } = fakeFetch(() => ({ status: 456, text: 'Quota exceeded' }));
    const err = await createDeepLClient('k', impl as any).translate(['x'], 'fr', 'de').catch((e) => e);
    expect(err).toBeInstanceOf(DeepLError);
    expect(err.quotaExceeded).toBe(true);
  });
  it('sans cle : non configure', () => {
    expect(createDeepLClient('  ').configured).toBe(false);
  });
});

/**
 * Traduction des chapitres via l'API DeepL (prioritaire sur l'IA quand
 * DEEPL_API_KEY est defini). Logique pure + fetch injectable pour les tests.
 *
 * - Cle « :fx » = compte gratuit (api-free.deepl.com), sinon compte payant.
 * - Plusieurs morceaux par requete (au plus 50 textes, ~100 000 caracteres).
 * - Quota du mois epuise (456) ou autre erreur : DeepLError, l'appelant
 *   reprend alors l'IA si elle est disponible.
 */
import type { TranslationLanguage } from '../utils/storyLanguage';

export const DEEPL_MAX_TEXTS = 50;
export const DEEPL_MAX_CHARS = 100_000;

// Codes cibles : DeepL exige une variante pour l'anglais et le portugais.
const TARGET_CODES: Record<TranslationLanguage, string> = {
  fr: 'FR', en: 'EN-US', es: 'ES', pt: 'PT-BR', ar: 'AR', de: 'DE',
};

export function deeplTargetCode(lang: TranslationLanguage): string {
  return TARGET_CODES[lang];
}

export function deeplSourceCode(lang: string): string | undefined {
  const base = String(lang || '').slice(0, 2).toUpperCase();
  return /^[A-Z]{2}$/.test(base) ? base : undefined;
}

export function deeplBaseUrl(key: string): string {
  return key.trim().endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com';
}

/** Contenu HTML (balises) : DeepL doit les garder a leur place. */
export function looksLikeHtml(text: string): boolean {
  return /<\/?[a-z][^>]*>/i.test(text);
}

/** Regroupe les textes en lots qui respectent les limites d'une requete. */
export function batchTexts(texts: string[], maxTexts = DEEPL_MAX_TEXTS, maxChars = DEEPL_MAX_CHARS): string[][] {
  const out: string[][] = [];
  let cur: string[] = [];
  let size = 0;
  for (const t of texts) {
    if (cur.length && (cur.length >= maxTexts || size + t.length > maxChars)) { out.push(cur); cur = []; size = 0; }
    cur.push(t);
    size += t.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

export class DeepLError extends Error {
  constructor(message: string, public status: number) { super(message); }
  /** Quota du mois atteint. */
  get quotaExceeded(): boolean { return this.status === 456; }
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<any>; text(): Promise<string> }>;

export interface DeepLClient {
  configured: boolean;
  translate(texts: string[], source: string, target: TranslationLanguage, opts?: { html?: boolean }): Promise<string[]>;
}

export function createDeepLClient(key: string | undefined, fetchImpl: FetchLike = fetch as unknown as FetchLike, timeoutMs = 90_000): DeepLClient {
  const apiKey = (key || '').trim();
  return {
    configured: !!apiKey,
    async translate(texts, source, target, opts) {
      if (!apiKey) throw new DeepLError('DeepL non configure', 0);
      const out: string[] = [];
      for (const batch of batchTexts(texts)) {
        const body: Record<string, unknown> = {
          text: batch,
          target_lang: deeplTargetCode(target),
          preserve_formatting: true,
        };
        const src = deeplSourceCode(source);
        if (src) body.source_lang = src;
        if (opts?.html) body.tag_handling = 'html';
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
          const res = await fetchImpl(`${deeplBaseUrl(apiKey)}/v2/translate`, {
            method: 'POST',
            headers: { Authorization: `DeepL-Auth-Key ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: ctrl.signal,
          });
          if (!res.ok) {
            const detail = (await res.text().catch(() => '')).slice(0, 200);
            throw new DeepLError(`DeepL ${res.status}${detail ? `: ${detail}` : ''}`, res.status);
          }
          const data = await res.json();
          const translations = Array.isArray(data?.translations) ? data.translations : [];
          if (translations.length !== batch.length) throw new DeepLError('Reponse DeepL incomplete', res.status);
          for (const t of translations) out.push(String(t?.text ?? ''));
        } finally {
          clearTimeout(timer);
        }
      }
      return out;
    },
  };
}

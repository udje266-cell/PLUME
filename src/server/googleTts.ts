/**
 * Voix « naturelle » via Google Cloud Text-to-Speech (API REST v1, cle API).
 * Logique pure + service injectable (fetch et stockage simules en test).
 *
 * - Choix de voix par langue de l'oeuvre et par genre (table ci-dessous).
 * - Decoupage sous la limite Google (5000 octets/requete) en respectant les
 *   phrases, puis concatenation des MP3 (flux MPEG concatenables tels quels).
 * - Quota mensuel de caracteres (compteur en base) : au-dela, plus d'appel.
 * - Cache durable par (voix, texte) : un passage n'est synthetise qu'une fois.
 */
import crypto from 'crypto';

export type TtsLang = 'fr' | 'en' | 'es' | 'pt' | 'ar' | 'de';
export type VoiceGender = 'female' | 'male';
export type VoiceFamily = 'neural2' | 'chirp3hd';

export const TTS_LANGS: readonly TtsLang[] = ['fr', 'en', 'es', 'pt', 'ar', 'de'];

interface LangVoices {
  languageCode: string;
  /** Neural2 (ou WaveNet si Neural2 n'existe pas pour la langue). */
  neural2: Record<VoiceGender, string>;
  /** Chirp 3 HD (plus naturel, meme palier gratuit d'1 M caracteres/mois). */
  chirp3hd: Record<VoiceGender, string>;
}

// Noms documentes par Google (cloud.google.com/text-to-speech/docs/voices).
// A modifier ici si Google renomme/retire une voix.
export const GOOGLE_VOICES: Record<TtsLang, LangVoices> = {
  fr: { languageCode: 'fr-FR', neural2: { female: 'fr-FR-Neural2-F', male: 'fr-FR-Neural2-G' }, chirp3hd: { female: 'fr-FR-Chirp3-HD-Aoede', male: 'fr-FR-Chirp3-HD-Charon' } },
  en: { languageCode: 'en-US', neural2: { female: 'en-US-Neural2-F', male: 'en-US-Neural2-D' }, chirp3hd: { female: 'en-US-Chirp3-HD-Aoede', male: 'en-US-Chirp3-HD-Charon' } },
  es: { languageCode: 'es-ES', neural2: { female: 'es-ES-Neural2-H', male: 'es-ES-Neural2-G' }, chirp3hd: { female: 'es-ES-Chirp3-HD-Aoede', male: 'es-ES-Chirp3-HD-Charon' } },
  pt: { languageCode: 'pt-BR', neural2: { female: 'pt-BR-Neural2-A', male: 'pt-BR-Neural2-B' }, chirp3hd: { female: 'pt-BR-Chirp3-HD-Aoede', male: 'pt-BR-Chirp3-HD-Charon' } },
  // Pas de Neural2 en arabe : WaveNet.
  ar: { languageCode: 'ar-XA', neural2: { female: 'ar-XA-Wavenet-A', male: 'ar-XA-Wavenet-B' }, chirp3hd: { female: 'ar-XA-Chirp3-HD-Aoede', male: 'ar-XA-Chirp3-HD-Charon' } },
  de: { languageCode: 'de-DE', neural2: { female: 'de-DE-Neural2-G', male: 'de-DE-Neural2-H' }, chirp3hd: { female: 'de-DE-Chirp3-HD-Aoede', male: 'de-DE-Chirp3-HD-Charon' } },
};

export interface GoogleVoice { languageCode: string; name: string; gender?: VoiceGender }

export function normalizeTtsLang(v: unknown): TtsLang {
  const s = typeof v === 'string' ? v.toLowerCase().slice(0, 2) : '';
  return (TTS_LANGS as readonly string[]).includes(s) ? (s as TtsLang) : 'fr';
}

export function normalizeGender(v: unknown): VoiceGender {
  return v === 'male' ? 'male' : 'female';
}

export function normalizeFamily(v: unknown): VoiceFamily {
  return v === 'chirp3hd' ? 'chirp3hd' : 'neural2';
}

export function pickGoogleVoice(lang: TtsLang, gender: VoiceGender, family: VoiceFamily = 'neural2'): GoogleVoice {
  const entry = GOOGLE_VOICES[lang] ?? GOOGLE_VOICES.fr;
  return { languageCode: entry.languageCode, name: entry[family][gender], gender };
}

/** Limite Google : 5000 octets de texte par requete ; on garde une marge. */
export const GOOGLE_MAX_BYTES = 4800;

const byteLen = (s: string) => Buffer.byteLength(s, 'utf8');
const SENTENCE_SPLIT = /(?<=[.!?…»"؟。])\s+/u;

function hardSplit(s: string, maxBytes: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of s.split(/\s+/)) {
    if (!word) continue;
    if (byteLen(word) > maxBytes) {
      if (cur) { out.push(cur); cur = ''; }
      let piece = '';
      for (const ch of word) {
        if (byteLen(piece + ch) > maxBytes) { out.push(piece); piece = ''; }
        piece += ch;
      }
      cur = piece;
      continue;
    }
    const next = cur ? `${cur} ${word}` : word;
    if (byteLen(next) > maxBytes) { out.push(cur); cur = word; } else { cur = next; }
  }
  if (cur) out.push(cur);
  return out;
}

/** Decoupe le texte en morceaux <= maxBytes (UTF-8), aux fins de phrases si possible. */
export function splitForTts(text: string, maxBytes: number = GOOGLE_MAX_BYTES): string[] {
  const clean = (text || '').trim();
  if (!clean) return [];
  if (byteLen(clean) <= maxBytes) return [clean];
  const out: string[] = [];
  let cur = '';
  for (const sentence of clean.split(SENTENCE_SPLIT)) {
    const units = byteLen(sentence) > maxBytes ? hardSplit(sentence, maxBytes) : [sentence];
    for (const unit of units) {
      const next = cur ? `${cur} ${unit}` : unit;
      if (byteLen(next) > maxBytes && cur) { out.push(cur); cur = unit; } else { cur = next; }
    }
  }
  if (cur) out.push(cur);
  return out;
}

export function monthKey(d: Date = new Date()): string {
  return d.toISOString().slice(0, 7); // AAAA-MM (UTC)
}

export function ttsCacheKey(provider: string, voice: string, text: string): string {
  return crypto.createHash('sha256').update(`${provider}|${voice}|${text}`).digest('hex');
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean; status: number; json: () => Promise<any>; text: () => Promise<string>;
}>;

export class GoogleTtsError extends Error {
  constructor(public status: number, detail: string) { super(`Google TTS ${status}: ${detail}`); }
}

export const GOOGLE_TTS_URL = 'https://texttospeech.googleapis.com/v1/text:synthesize';

/** Synthetise le texte (decoupe si besoin) et renvoie un MP3 unique. */
export async function synthesizeGoogle(text: string, voice: GoogleVoice, apiKey: string, fetchImpl: FetchLike): Promise<Buffer> {
  const parts: Buffer[] = [];
  for (const chunk of splitForTts(text)) {
    const call = (voiceSpec: Record<string, string>) => fetchImpl(`${GOOGLE_TTS_URL}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        input: { text: chunk },
        voice: voiceSpec,
        audioConfig: { audioEncoding: 'MP3' },
      }),
    });
    let res = await call({ languageCode: voice.languageCode, name: voice.name });
    // Nom de voix inconnu (renomme par Google) : on laisse Google choisir une
    // voix de la meme langue et du meme genre plutot que d'echouer.
    if (res.status === 400) {
      res = await call({
        languageCode: voice.languageCode,
        ssmlGender: voice.gender === 'male' ? 'MALE' : 'FEMALE',
      });
    }
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.text()).slice(0, 200); } catch { /* ignore */ }
      throw new GoogleTtsError(res.status, detail);
    }
    const data = await res.json();
    if (typeof data?.audioContent !== 'string' || !data.audioContent) throw new GoogleTtsError(502, 'audioContent manquant');
    parts.push(Buffer.from(data.audioContent, 'base64'));
  }
  return Buffer.concat(parts);
}

/** Stockage durable (cache audio + compteur mensuel). */
export interface TtsStore {
  getAudio(key: string): Promise<Buffer | null>;
  putAudio(key: string, voice: string, audio: Buffer): Promise<void>;
  getMonthlyChars(provider: string, month: string): Promise<number>;
  addMonthlyChars(provider: string, month: string, chars: number): Promise<void>;
}

export interface GoogleTtsConfig {
  apiKey: string;
  monthlyCharLimit: number;
  family: VoiceFamily;
  store: TtsStore;
  fetchImpl: FetchLike;
  now?: () => Date;
}

export type GoogleTtsResult =
  | { status: 'ok'; audio: Buffer; cache: 'hit' | 'miss'; voice: string }
  | { status: 'quota' }
  | { status: 'disabled' };

export const DEFAULT_GOOGLE_MONTHLY_LIMIT = 900_000;

export function parseMonthlyLimit(v: unknown): number {
  if (typeof v !== 'string' && typeof v !== 'number') return DEFAULT_GOOGLE_MONTHLY_LIMIT;
  if (typeof v === 'string' && !v.trim()) return DEFAULT_GOOGLE_MONTHLY_LIMIT;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : DEFAULT_GOOGLE_MONTHLY_LIMIT;
}

export function createGoogleTts(cfg: GoogleTtsConfig) {
  const now = cfg.now ?? (() => new Date());
  return {
    get enabled() { return !!cfg.apiKey; },
    async synthesize(text: string, lang: TtsLang, gender: VoiceGender): Promise<GoogleTtsResult> {
      if (!cfg.apiKey) return { status: 'disabled' };
      const voice = pickGoogleVoice(lang, gender, cfg.family);
      const key = ttsCacheKey('google', voice.name, text);
      const cached = await cfg.store.getAudio(key);
      if (cached) return { status: 'ok', audio: cached, cache: 'hit', voice: voice.name };
      const month = monthKey(now());
      const used = await cfg.store.getMonthlyChars('google', month);
      if (used + text.length > cfg.monthlyCharLimit) return { status: 'quota' };
      const audio = await synthesizeGoogle(text, voice, cfg.apiKey, cfg.fetchImpl);
      await cfg.store.addMonthlyChars('google', month, text.length);
      await cfg.store.putAudio(key, voice.name, audio);
      return { status: 'ok', audio, cache: 'miss', voice: voice.name };
    },
  };
}

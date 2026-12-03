// Catalogue des voix Piper (synthese SUR L'APPAREIL) et logique pure de choix.
//
// Seules des voix dont le jeu de donnees autorise l'usage commercial sont
// listees (verification des MODEL_CARD de rhasspy/piper-voices : voir
// docs/VOIX.md). Les fichiers sont telecharges a la demande depuis Hugging Face,
// a une revision FIGEE du depot (un modele ne change pas sous nos pieds).

export type PiperLang = 'fr' | 'en' | 'es' | 'pt' | 'ar' | 'de';
export type PiperGender = 'female' | 'male';

export interface PiperVoice {
  /** Identifiant Piper (nom du fichier sans extension). */
  key: string;
  lang: PiperLang;
  gender: PiperGender;
  /** Chemin dans le depot Hugging Face (sans extension). */
  path: string;
  /** Locuteur pour les modeles multi-voix (sinon absent). */
  speakerId?: number;
  /** Taille du fichier .onnx, en octets (voices.json). */
  sizeBytes: number;
  license: string;
}

/** Revision figee du depot rhasspy/piper-voices (verifiee le 2026-12-03). */
export const PIPER_VOICES_REVISION = '670c4b326e8dfbdbbe6c14a9c5f56d4bb93dcd05';
export const PIPER_VOICES_BASE = `https://huggingface.co/rhasspy/piper-voices/resolve/${PIPER_VOICES_REVISION}`;

// Moteur (telecharge une seule fois, partage par toutes les voix) : ONNX Runtime
// Web (MIT) + phonemiseur espeak-ng compile en WebAssembly.
export const ORT_VERSION = '1.23.2';
export const ENGINE_FILES = [
  { url: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/ort-wasm-simd-threaded.wasm`, sizeBytes: 11_905_541 },
  { url: 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.wasm', sizeBytes: 635_212 },
  { url: 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.data', sizeBytes: 18_077_249 },
] as const;
export const ENGINE_SIZE_BYTES = ENGINE_FILES.reduce((s, f) => s + f.sizeBytes, 0);

export const PIPER_VOICES: readonly PiperVoice[] = Object.freeze([
  { key: 'fr_FR-siwis-medium', lang: 'fr', gender: 'female', path: 'fr/fr_FR/siwis/medium/fr_FR-siwis-medium', sizeBytes: 63_221_984, license: 'CC BY 4.0' },
  { key: 'fr_FR-upmc-medium', lang: 'fr', gender: 'male', path: 'fr/fr_FR/upmc/medium/fr_FR-upmc-medium', speakerId: 1, sizeBytes: 76_753_841, license: 'CC BY-SA 4.0' },
  { key: 'en_US-kristin-medium', lang: 'en', gender: 'female', path: 'en/en_US/kristin/medium/en_US-kristin-medium', sizeBytes: 63_531_379, license: 'Domaine public' },
  { key: 'en_US-norman-medium', lang: 'en', gender: 'male', path: 'en/en_US/norman/medium/en_US-norman-medium', sizeBytes: 63_531_379, license: 'Domaine public' },
  { key: 'es_ES-sharvard-medium', lang: 'es', gender: 'female', path: 'es/es_ES/sharvard/medium/es_ES-sharvard-medium', speakerId: 1, sizeBytes: 76_753_841, license: 'CC BY 3.0' },
  { key: 'es_ES-davefx-medium', lang: 'es', gender: 'male', path: 'es/es_ES/davefx/medium/es_ES-davefx-medium', sizeBytes: 63_221_984, license: 'CC0' },
  { key: 'pt_BR-faber-medium', lang: 'pt', gender: 'male', path: 'pt/pt_BR/faber/medium/pt_BR-faber-medium', sizeBytes: 63_221_984, license: 'CC0' },
  { key: 'ar_JO-clartts-medium', lang: 'ar', gender: 'male', path: 'ar/ar_JO/clartts/medium/ar_JO-clartts-medium', sizeBytes: 63_221_984, license: 'CC BY 4.0' },
  { key: 'de_DE-kerstin-medium', lang: 'de', gender: 'female', path: 'de/de_DE/kerstin/medium/de_DE-kerstin-medium', sizeBytes: 63_221_984, license: 'CC0' },
  { key: 'de_DE-thorsten-medium', lang: 'de', gender: 'male', path: 'de/de_DE/thorsten/medium/de_DE-thorsten-medium', sizeBytes: 63_221_984, license: 'CC0' },
]);

/**
 * Variantes « low » (environ 2x plus rapides) des MEMES locuteurs, meme jeu de
 * donnees donc meme licence. Seules celles publiees dans rhasspy/piper-voices
 * a la revision figee : fr siwis, de kerstin, de thorsten (les autres voix
 * n'ont pas de variante low : la voix medium est alors utilisee).
 */
export const PIPER_FAST_VOICES: readonly PiperVoice[] = Object.freeze([
  { key: 'fr_FR-siwis-low', lang: 'fr', gender: 'female', path: 'fr/fr_FR/siwis/low/fr_FR-siwis-low', sizeBytes: 28_130_791, license: 'CC BY 4.0' },
  { key: 'de_DE-kerstin-low', lang: 'de', gender: 'female', path: 'de/de_DE/kerstin/low/de_DE-kerstin-low', sizeBytes: 63_104_526, license: 'CC0' },
  { key: 'de_DE-thorsten-low', lang: 'de', gender: 'male', path: 'de/de_DE/thorsten/low/de_DE-thorsten-low', sizeBytes: 63_104_526, license: 'CC0' },
]);

export type PiperQuality = 'quality' | 'fast';

/** Variante rapide d'une voix (meme locuteur), sinon null. */
export function fastVariant(v: PiperVoice): PiperVoice | null {
  const stem = v.key.replace(/-(medium|high)$/, '');
  return PIPER_FAST_VOICES.find((f) => f.key === `${stem}-low`) ?? null;
}

/** Appareil lent : 4 coeurs ou moins, ou 4 Go de memoire ou moins. */
export function defaultPiperQuality(hw: { cores?: number; memoryGb?: number }): PiperQuality {
  const slow = (hw.cores !== undefined && hw.cores <= 4) || (hw.memoryGb !== undefined && hw.memoryGb <= 4);
  return slow ? 'fast' : 'quality';
}

export function modelUrl(v: PiperVoice): string { return `${PIPER_VOICES_BASE}/${v.path}.onnx`; }
export function configUrl(v: PiperVoice): string { return `${PIPER_VOICES_BASE}/${v.path}.onnx.json`; }

/**
 * Voix Piper pour une langue et un genre. Si la langue n'a qu'une voix sous
 * licence compatible, on la renvoie quel que soit le genre demande.
 */
export function pickPiperVoice(lang: string, gender: PiperGender = 'female', quality: PiperQuality = 'quality'): PiperVoice | null {
  const candidates = PIPER_VOICES.filter((v) => v.lang === lang);
  if (!candidates.length) return null;
  const base = candidates.find((v) => v.gender === gender) ?? candidates[0];
  return quality === 'fast' ? (fastVariant(base) ?? base) : base;
}

/** L'autre variante (qualite <-> rapide) du meme locuteur, si elle existe. */
export function otherVariant(v: PiperVoice): PiperVoice | null {
  if (v.key.endsWith('-low')) return PIPER_VOICES.find((m) => m.key === v.key.replace(/-low$/, '-medium')) ?? null;
  return fastVariant(v);
}

export function findVoice(key: string): PiperVoice | null {
  return PIPER_VOICES.find((v) => v.key === key) ?? PIPER_FAST_VOICES.find((v) => v.key === key) ?? null;
}

/** La langue propose-t-elle le choix feminine/masculine ? */
export function hasGenderChoice(lang: string): boolean {
  const genders = new Set(PIPER_VOICES.filter((v) => v.lang === lang).map((v) => v.gender));
  return genders.size > 1;
}

export type TtsEngine = 'server' | 'piper' | 'device';

export interface EngineInputs {
  /** /api/features.naturalVoice (et le serveur a repondu disponible). */
  serverVoice: boolean;
  /** Le navigateur sait faire tourner Piper (WebAssembly + Worker + Cache API). */
  piperSupported: boolean;
  /** Une voix Piper existe pour cette langue. */
  piperVoiceExists: boolean;
  /** La voix (et le moteur) sont deja en cache sur l'appareil. */
  piperCached: boolean;
}

/**
 * Ordre de priorite : voix serveur > Piper (seulement si deja telechargee) >
 * voix du telephone. Un telechargement eventuel est decide a part
 * (`shouldDownloadPiper`) : on ne fait jamais attendre la lecture.
 */
export function chooseEngine(i: EngineInputs): TtsEngine {
  if (i.serverVoice) return 'server';
  if (i.piperSupported && i.piperVoiceExists && i.piperCached) return 'piper';
  return 'device';
}

export type ConnectionKind = 'wifi' | 'cellular' | 'none' | 'unknown';

/**
 * Autorise-t-on un telechargement de voix maintenant ?
 * - hors ligne : non ;
 * - « Wi-Fi uniquement » : seulement en Wi-Fi (ou Ethernet, rapporte comme
 *   wifi) ; si le type de connexion est inconnu (navigateur de bureau sans
 *   navigator.connection), on autorise : c'est le cas d'un ordinateur.
 */
export function downloadAllowed(wifiOnly: boolean, connection: ConnectionKind): boolean {
  if (connection === 'none') return false;
  if (!wifiOnly) return true;
  return connection === 'wifi' || connection === 'unknown';
}

/** Normalise navigator.connection.type / Capacitor Network connectionType. */
export function toConnectionKind(type: string | undefined | null, online = true): ConnectionKind {
  if (!online) return 'none';
  switch ((type || '').toLowerCase()) {
    case 'wifi':
    case 'ethernet':
      return 'wifi';
    case 'cellular':
    case 'bluetooth':
    case 'wimax':
      return 'cellular';
    case 'none':
      return 'none';
    default:
      return 'unknown';
  }
}

/** Assez de place ? On garde une marge de 20 % (stockage du navigateur). */
export function hasRoomFor(neededBytes: number, estimate: { quota?: number; usage?: number } | null): boolean {
  if (!estimate || typeof estimate.quota !== 'number') return true; // inconnu : on tente
  const free = estimate.quota - (estimate.usage ?? 0);
  return free >= neededBytes * 1.2;
}

/** Octets -> Mo arrondis (affichage). */
export function toMegabytes(bytes: number): number {
  return Math.max(1, Math.round(bytes / 1_000_000));
}

/** Vitesse de lecture -> length_scale Piper (plus petit = plus rapide). */
export function rateToLengthScale(rate: number, base = 1): number {
  const r = Math.min(2, Math.max(0.5, Number.isFinite(rate) ? rate : 1));
  return Math.round((base / r) * 1000) / 1000;
}

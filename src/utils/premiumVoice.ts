/**
 * Voix premium pre-generees (un MP3 par chapitre). Fonctions PURES : choix du
 * mode de lecture, paragraphe courant d'apres currentTime, point de reprise.
 */
export type PremiumNarratorId = 'ryan' | 'aiden' | 'serena' | 'chatterbox_f';
/** auto = meilleure voix premium prete pour le chapitre ; standard = voix de l'appareil. */
export type PremiumVoiceChoice = 'auto' | PremiumNarratorId | 'standard';
export const PREMIUM_VOICE_CHOICES: PremiumVoiceChoice[] = ['auto', 'ryan', 'aiden', 'serena', 'chatterbox_f', 'standard'];

export interface Narrator {
  id: PremiumNarratorId;
  name: string;
  gender: 'female' | 'male';
  /** Fichier d'extrait dans public/voices/samples/ (sans prefixe de langue). */
  sample: string;
}
/** Narrateurs premium, dans l'ordre de preference de l'option « auto ». */
export const NARRATORS: Narrator[] = [
  { id: 'ryan', name: 'Ryan', gender: 'male', sample: 'qwen_ryan' },
  { id: 'aiden', name: 'Aiden', gender: 'male', sample: 'qwen_aiden' },
  { id: 'serena', name: 'Serena', gender: 'female', sample: 'qwen_serena' },
  { id: 'chatterbox_f', name: 'Clara', gender: 'female', sample: 'chatterbox_default' },
];

export function narratorById(id: string | undefined | null): Narrator | undefined {
  return NARRATORS.find((n) => n.id === id);
}

/** URL de l'extrait embarque : francais pour un livre/interface en francais, anglais sinon. */
export function narratorSampleUrl(n: Narrator, lang: string): string {
  const l = String(lang || '').toLowerCase().startsWith('fr') ? 'fr' : 'en';
  return `/voices/samples/${l}_${n.sample}.mp3`;
}
/** Langues des oeuvres pour lesquelles des voix premium sont generees. */
export const PREMIUM_AUDIO_LANGS = ['fr', 'en'];

export interface PremiumAudioInfo {
  available: boolean;
  /** Voix effectivement servie (utile en mode auto). */
  voice?: string;
  url?: string;
  paragraphOffsets?: number[];
}

/**
 * Voix effectivement utilisee : sous cadenas (voix serveur verrouillees),
 * tout choix premium ou « auto » est ramene sur la voix standard.
 */
export function effectivePremiumVoice(v: PremiumVoiceChoice, unlocked: boolean): PremiumVoiceChoice {
  return unlocked ? v : 'standard';
}

export function sanitizePremiumVoice(v: unknown): PremiumVoiceChoice {
  return PREMIUM_VOICE_CHOICES.includes(v as PremiumVoiceChoice) ? (v as PremiumVoiceChoice) : 'auto';
}

/**
 * Faut-il demander l'audio premium ? Non pour la voix standard, ni pour un
 * chapitre lu en traduction, ni pour une langue non couverte.
 */
export function shouldTryPremium(voice: PremiumVoiceChoice, storyLang: string, translated: boolean): boolean {
  return voice !== 'standard' && !translated && PREMIUM_AUDIO_LANGS.includes(storyLang);
}

export type PlaybackMode = 'premium' | 'fallback-pending' | 'fallback';

/**
 * premium si l'audio est pret ; sinon chaine habituelle, avec mention
 * « pas encore enregistre » seulement si un narrateur precis etait choisi.
 */
export function choosePlaybackMode(voice: PremiumVoiceChoice, info: PremiumAudioInfo | null, paragraphCount: number): PlaybackMode {
  if (voice === 'standard') return 'fallback';
  if (info?.available && info.url && Array.isArray(info.paragraphOffsets) && info.paragraphOffsets.length === paragraphCount) return 'premium';
  return voice === 'auto' ? 'fallback' : 'fallback-pending';
}

/** Index du paragraphe en cours a l'instant t (offsets croissants). */
export function paragraphAtTime(offsets: number[], t: number): number {
  if (!offsets.length) return 0;
  let lo = 0;
  let hi = offsets.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (offsets[mid] <= t) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/** Instant de reprise pour un paragraphe demande (borne au chapitre). */
export function timeForParagraph(offsets: number[], idx: number): number {
  if (!offsets.length) return 0;
  return offsets[Math.min(Math.max(0, idx), offsets.length - 1)];
}

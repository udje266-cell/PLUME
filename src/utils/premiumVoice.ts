/**
 * Voix premium pre-generees (un MP3 par chapitre). Fonctions PURES : choix du
 * mode de lecture, paragraphe courant d'apres currentTime, point de reprise.
 */
export type PremiumVoiceChoice = 'auto' | 'ryan' | 'aiden' | 'serena' | 'chatterbox_f';
export const PREMIUM_VOICE_CHOICES: PremiumVoiceChoice[] = ['auto', 'ryan', 'aiden', 'serena', 'chatterbox_f'];
/** Langues des oeuvres pour lesquelles des voix premium sont generees. */
export const PREMIUM_AUDIO_LANGS = ['fr', 'en'];

export interface PremiumAudioInfo {
  available: boolean;
  url?: string;
  paragraphOffsets?: number[];
}

export function sanitizePremiumVoice(v: unknown): PremiumVoiceChoice {
  return PREMIUM_VOICE_CHOICES.includes(v as PremiumVoiceChoice) ? (v as PremiumVoiceChoice) : 'auto';
}

/**
 * Faut-il demander l'audio premium ? Non en mode auto, ni pour un chapitre lu
 * en traduction, ni pour une langue non couverte.
 */
export function shouldTryPremium(voice: PremiumVoiceChoice, storyLang: string, translated: boolean): boolean {
  return voice !== 'auto' && !translated && PREMIUM_AUDIO_LANGS.includes(storyLang);
}

export type PlaybackMode = 'premium' | 'fallback-pending' | 'fallback';

/** premium si l'audio est pret, sinon chaine habituelle (avec mention si une voix premium etait choisie). */
export function choosePlaybackMode(voice: PremiumVoiceChoice, info: PremiumAudioInfo | null, paragraphCount: number): PlaybackMode {
  if (voice === 'auto') return 'fallback';
  if (info?.available && info.url && Array.isArray(info.paragraphOffsets) && info.paragraphOffsets.length === paragraphCount) return 'premium';
  return 'fallback-pending';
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

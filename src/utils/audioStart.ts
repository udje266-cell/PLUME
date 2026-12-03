/**
 * Demarrage rapide du livre audio : decisions PURES prises au clic (sans
 * reseau) et conditions de la pre-synthese faite a l'ouverture du chapitre.
 */
import { choosePlaybackMode, shouldTryPremium, type PremiumAudioInfo, type PremiumVoiceChoice } from './premiumVoice';

/** Attente maximale de la reponse premium encore en vol au moment du clic. */
export const PREMIUM_DECISION_TIMEOUT_MS = 300;
/** Delai avant la pre-synthese (laisse l'ouverture du chapitre se terminer). */
export const PRESYNTH_DELAY_MS = 600;

export type ChapterStart =
  | { kind: 'premium'; url: string; offsets: number[] }
  /** Voix standard ; request = signaler au serveur qu'on attend ce narrateur. */
  | { kind: 'speak'; request: boolean }
  /** Disponibilite premium encore inconnue (requete en vol). */
  | { kind: 'unknown' };

export interface ChapterStartInput {
  voice: PremiumVoiceChoice;
  storyLang: string;
  translated: boolean;
  /** undefined = pas encore connu ; null = echec / absent. */
  info: PremiumAudioInfo | null | undefined;
  paragraphCount: number;
}

/** Decision synchrone au clic, d'apres la disponibilite premium deja en cache. */
export function decideChapterStart(i: ChapterStartInput): ChapterStart {
  if (!shouldTryPremium(i.voice, i.storyLang, i.translated)) return { kind: 'speak', request: false };
  if (i.info === undefined) return { kind: 'unknown' };
  const mode = choosePlaybackMode(i.voice, i.info, i.paragraphCount);
  if (mode === 'premium' && i.info?.url && i.info.paragraphOffsets) {
    return { kind: 'premium', url: i.info.url, offsets: i.info.paragraphOffsets };
  }
  return { kind: 'speak', request: i.voice !== 'auto' };
}

export interface PreSynthInput {
  audiobookEnabled: boolean;
  isSpeaking: boolean;
  piperSupported: boolean;
  /** Le premier paragraphe sera lu en audio premium. */
  premiumReady: boolean;
  /** Voix serveur (Google) prioritaire sur Piper. */
  serverFirst: boolean;
  text: string;
}

/** Pre-synthetiser le premier paragraphe avec Piper ? (voix deja en cache verifiee a part) */
export function shouldPreSynthesize(i: PreSynthInput): boolean {
  return i.audiobookEnabled && !i.isSpeaking && i.piperSupported && !i.premiumReady && !i.serverFirst && /\p{L}/u.test(i.text);
}

/** Resout avec la valeur de p, ou `fallback` si p tarde plus de ms. */
export function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    p.then((v) => { clearTimeout(timer); resolve(v); }, () => { clearTimeout(timer); resolve(fallback); });
  });
}

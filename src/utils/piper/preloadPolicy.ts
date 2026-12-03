/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Politique de PRÉCHARGEMENT du modèle Piper (léger : aucun import du moteur).
 * Le préchargement (ONNX Runtime + modèle de voix, plusieurs dizaines de Mo en
 * mémoire et du calcul) ne doit JAMAIS concurrencer le démarrage : il n'a lieu
 * qu'en tâche de fond, plusieurs secondes après l'accueil, et seulement si
 * l'audio a servi récemment (plus strict encore sur un appareil lent).
 */

export const PIPER_LAST_USED_KEY = 'plume.piper.lastUsedAt';
/** Délai minimal après le lancement avant de précharger. */
export const PIPER_PRELOAD_DELAY_MS = 8000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Appareil normal : audio utilisé dans les 7 derniers jours. */
export const RECENT_USE_MS = 7 * DAY_MS;
/** Appareil lent : audio utilisé dans les dernières 24 h. */
export const RECENT_USE_SLOW_MS = DAY_MS;

export interface PreloadContext {
  lastUsedAt: number | null;
  now: number;
  cores?: number;
  memoryGb?: number;
  audioEnabled: boolean;
}

export function isSlowDevice(cores?: number, memoryGb?: number): boolean {
  return (cores !== undefined && cores <= 4) || (memoryGb !== undefined && memoryGb <= 3);
}

export function shouldPreloadPiper({ lastUsedAt, now, cores, memoryGb, audioEnabled }: PreloadContext): boolean {
  if (!audioEnabled || lastUsedAt === null || !Number.isFinite(lastUsedAt)) return false;
  const window = isSlowDevice(cores, memoryGb) ? RECENT_USE_SLOW_MS : RECENT_USE_MS;
  return now - lastUsedAt <= window;
}

export function markPiperUsed(now: number = Date.now()): void {
  try { localStorage.setItem(PIPER_LAST_USED_KEY, String(now)); } catch { /* stockage indisponible */ }
}

export function readPiperLastUsed(): number | null {
  try {
    const raw = localStorage.getItem(PIPER_LAST_USED_KEY);
    const n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

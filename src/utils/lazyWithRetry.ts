/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Chargement différé FIABLE des écrans lourds. Certaines WebView Android ont
 * déjà échoué à charger un morceau (chunk) du code : on relance l'import
 * plusieurs fois, puis on recharge la page UNE fois (garde en sessionStorage)
 * avant d'abandonner — au lieu d'un écran qui ne s'ouvre jamais.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RELOAD_GUARD_KEY = 'plume_chunk_reload';
export const IMPORT_ATTEMPTS = 3;
const RETRY_BASE_MS = 400;

type Importer<T> = () => Promise<T>;

/** Relance `importer` jusqu'à `attempts` fois (délai croissant). */
export async function importWithRetry<T>(
  importer: Importer<T>,
  attempts: number = IMPORT_ATTEMPTS,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await importer();
    } catch (err) {
      lastError = err;
      if (i < attempts - 1) await sleep(RETRY_BASE_MS * (i + 1));
    }
  }
  throw lastError;
}

function reloadOnce(): boolean {
  try {
    if (sessionStorage.getItem(RELOAD_GUARD_KEY)) return false;
    sessionStorage.setItem(RELOAD_GUARD_KEY, '1');
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

/** Mémorise les imports pour pouvoir les PRÉCHARGER en tâche de fond. */
const preloaders: Array<() => Promise<unknown>> = [];

export interface LazyOptions {
  /** false : ecran lourd ou rare, jamais precharge en tache de fond. */
  preload?: boolean;
}

export function lazyWithRetry<T extends ComponentType<any>>(importer: Importer<{ default: T }>, options: LazyOptions = {}): LazyExoticComponent<T> {
  let pending: Promise<{ default: T }> | null = null;
  const load = () => {
    if (!pending) {
      pending = importWithRetry(importer).then((mod) => {
        try { sessionStorage.removeItem(RELOAD_GUARD_KEY); } catch { /* ignore */ }
        return mod;
      }).catch((err) => {
        pending = null;
        if (reloadOnce()) return new Promise<never>(() => { /* la page se recharge */ });
        throw err;
      });
    }
    return pending;
  };
  if (options.preload !== false) preloaders.push(load);
  return lazy(load);
}

/**
 * Précharge tous les écrans différés quand le navigateur est inactif, APRÈS
 * l'affichage de l'accueil : ouvrir un livre ou un onglet reste instantané.
 */
export function preloadLazyScreens(delayMs = 3000): void {
  const run = () => {
    // Un par un, pour ne pas saturer le thread principal d'un appareil lent.
    preloaders.reduce<Promise<unknown>>((p, load) => p.then(() => load().catch(() => undefined)), Promise.resolve());
  };
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 5000 }) : run()), delayMs);
}

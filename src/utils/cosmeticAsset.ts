/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Illustrations animees LOURDES (packs de la Collection d'or) : elles ne sont
 * PAS rangees dans l'APK (scripts/strip-remote-cosmetics.mjs les retire du
 * build mobile). L'app native les telecharge a la demande depuis le serveur,
 * qui les sert avec un cache long : chaque animation n'est telechargee qu'une
 * fois. Sur le web, le chemin relatif suffit (meme serveur).
 */
import { Capacitor } from '@capacitor/core';
import { API_BASE } from './api';

/** Packs dont les animations sont telechargees a la demande. */
export const REMOTE_COSMETIC_KEYS = ['fenrir', 'mamiwata', 'anansi', 'baleine', 'chouette', 'griot', 'machine', 'courrier', 'dawn'] as const;

const REMOTE_RE = new RegExp(`^/cosmetics/(frames|banners|cards)/(frame|banner|card)_(${REMOTE_COSMETIC_KEYS.join('|')})\\.webp$`);

export function isRemoteCosmetic(path: string): boolean {
  return REMOTE_RE.test(path);
}

/**
 * Version des illustrations redessinees : le serveur les garde 7 jours en
 * cache, donc une nouvelle version change d'adresse pour s'afficher tout de suite.
 */
export const COSMETIC_VERSIONS: Record<string, number> = {
  frame_anansi: 3,
  frame_machine: 3,
  frame_courrier: 3,
};

function versioned(path: string): string {
  const stem = path.match(/\/([a-z_]+)\.webp$/)?.[1];
  const v = stem ? COSMETIC_VERSIONS[stem] : undefined;
  return v ? `${path}?v=${v}` : path;
}

/** URL a utiliser pour une illustration de /cosmetics (distante si lourde, en natif). */
export function cosmeticSrc(path: string, native: boolean = Capacitor.isNativePlatform(), base: string = API_BASE): string {
  return versioned(native && base && isRemoteCosmetic(path) ? `${base}${path}` : path);
}

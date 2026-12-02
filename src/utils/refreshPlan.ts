/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Rafraîchissement CIBLÉ par onglet : chaque onglet ne recharge que ses
 * données, et une même ressource n'est pas rechargée plus d'une fois par
 * intervalle minimal (le temps réel Socket.io tient l'état à jour entre-temps).
 */

export type RefreshResource = 'users' | 'account' | 'stories' | 'mine' | 'comments' | 'conversations' | 'groups';

export const RESOURCE_MIN_INTERVAL_MS = 60_000;

export const ALL_RESOURCES: RefreshResource[] = ['users', 'account', 'stories', 'mine', 'comments', 'conversations', 'groups'];

const TAB_RESOURCES: Record<string, RefreshResource[]> = {
  home: ['stories', 'account', 'comments'],
  explore: ['stories'],
  library: ['stories', 'account'],
  write: ['stories', 'mine'],
  messages: ['conversations', 'groups'],
  profile: ['users', 'account', 'stories', 'mine', 'comments'],
  achievements: ['users', 'account'],
  admin: ['users', 'stories', 'comments'],
};

/** Ressources utiles à un onglet (onglet inconnu : aucune). */
export function resourcesForTab(tab: string): RefreshResource[] {
  return TAB_RESOURCES[tab] || [];
}

/** Ressources à recharger maintenant (dernier chargement plus vieux que l'intervalle). */
export function dueResources(
  wanted: RefreshResource[],
  lastRefreshed: Partial<Record<RefreshResource, number>>,
  now: number,
  minIntervalMs: number = RESOURCE_MIN_INTERVAL_MS,
): RefreshResource[] {
  return Array.from(new Set(wanted)).filter((r) => now - (lastRefreshed[r] ?? -Infinity) >= minIntervalMs);
}

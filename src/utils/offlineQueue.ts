/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * File d'attente d'actions HORS-LIGNE. Quand le réseau est absent (ou qu'une
 * requête de synchronisation échoue), on met l'action de côté ; elle est rejouée
 * automatiquement au retour de la connexion. Réservée aux actions IDEMPOTENTES
 * (like/unlike, favori, suivi, « lu », note) → un rejeu ne crée pas de doublon.
 */

import { authHeaders } from './auth';

export interface QueuedAction {
  id: string;
  method: 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: any;
  /** Clé de dédoublonnage : les actions de même clé fusionnent (la dernière gagne). */
  key?: string;
  /** Compte proprietaire : l'action n'est rejouee que pour CE compte. */
  userId: string;
  ts: number;
}

const STORAGE_KEY = 'plume_offline_queue_v1';
const MAX_ITEMS = 300;

/** Compte courant (null = deconnecte : aucune action n'est mise en file ni rejouee). */
let ownerId: string | null = null;

/** Pure : actions appartenant a un compte (les anciennes sans proprietaire sont exclues). */
export function actionsForUser(q: readonly QueuedAction[], userId: string | null): QueuedAction[] {
  if (!userId) return [];
  return q.filter((a) => a.userId === userId);
}

/**
 * Definit le compte courant. Les actions d'autres comptes (ou sans proprietaire,
 * format historique) sont PURGEES : elles ne doivent jamais etre rejouees avec
 * le jeton d'un autre utilisateur.
 */
export function setQueueOwner(userId: string | null): void {
  ownerId = userId;
  const q = read();
  const kept = actionsForUser(q, userId);
  if (kept.length !== q.length) write(kept);
  notify();
}

/** Vide entierement la file (deconnexion). */
export function clearQueue(): void {
  ownerId = null;
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* stockage indisponible */ }
  notify();
}

function read(): QueuedAction[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function write(q: QueuedAction[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(q.slice(-MAX_ITEMS)));
  } catch {
    /* stockage indisponible */
  }
}

export function queueLength(): number {
  return actionsForUser(read(), ownerId).length;
}

/** Ajoute une action à la file (fusion par `key` : la dernière intention gagne). */
export function enqueueAction(a: Omit<QueuedAction, 'id' | 'ts' | 'userId'>): void {
  const userId = ownerId;
  if (!userId) return; // pas de compte : rien a rejouer plus tard
  const q = read();
  const others = a.key ? q.filter((x) => !(x.key === a.key && x.userId === userId)) : q;
  write([
    ...others,
    { ...a, userId, id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, ts: Date.now() },
  ]);
  notify();
}

const listeners = new Set<(n: number) => void>();
export function onQueueChange(fn: (n: number) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notify() {
  const n = queueLength();
  listeners.forEach((fn) => { try { fn(n); } catch { /* ignore */ } });
}

let flushing = false;

/**
 * Rejoue la file dans l'ordre. S'arrête (et conserve la file) à la première
 * erreur réseau/serveur (5xx) pour réessayer plus tard ; abandonne une action
 * sur erreur client définitive (4xx hors 408/429) afin d'éviter une boucle.
 */
export async function flushQueue(): Promise<void> {
  if (flushing) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const userId = ownerId;
  if (!userId || actionsForUser(read(), userId).length === 0) return;
  flushing = true;
  try {
    // Boucle FIFO : on relit la file à chaque tour (elle peut changer).
    // eslint-disable-next-line no-constant-condition
    while (true) {
      // Arret si le compte a change pendant le rejeu.
      if (ownerId !== userId) break;
      const q = actionsForUser(read(), userId);
      if (q.length === 0) break;
      const a = q[0];
      let done = false;
      let stop = false;
      try {
        const res = await fetch(a.path, {
          method: a.method,
          headers: authHeaders(a.body ? { 'Content-Type': 'application/json' } : {}),
          body: a.body ? JSON.stringify(a.body) : undefined,
        });
        if (res.ok || res.status === 404 || res.status === 409) {
          done = true; // succès, ou déjà appliqué/idempotent → on retire
        } else if (res.status === 401) {
          // Session expirée : on CONSERVE l'action et on s'arrête — elle sera
          // rejouée après reconnexion. La jeter perdait silencieusement des
          // likes/lectures quand le token expirait.
          stop = true;
        } else if (res.status === 403) {
          // Refus DEFINITIF (action interdite pour ce compte) : la garder
          // bloquait toute la file et laissait le bandeau « en attente » allume.
          done = true;
        } else if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
          done = true; // erreur client définitive → on abandonne (pas de boucle)
        } else {
          stop = true; // 5xx / 408 / 429 → on réessaiera plus tard
        }
      } catch {
        stop = true; // réseau indisponible → on réessaiera plus tard
      }
      if (done) {
        write(read().filter((x) => x.id !== a.id));
        notify();
      }
      if (stop) break;
    }
  } finally {
    flushing = false;
  }
}

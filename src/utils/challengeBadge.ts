/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pastille des defis : nombre de defis reussis mais pas encore encaisses,
 * affichee sur l'entree « Defis » du volet lateral (1, 2, ... 9+) et en point
 * sur le bouton du menu, pour qu'on le sache sans ouvrir l'ecran des defis.
 */

import { useSyncExternalStore } from 'react';
import { authHeaders } from './auth';

interface ChallengeLike { target: number; progress: number; claimed: boolean }
interface ChallengesLike { daily?: ChallengeLike[]; weekly?: ChallengeLike; weeklies?: ChallengeLike[] }

/** Defis atteints (progression >= objectif) qui attendent d'etre encaisses. */
export function readyChallengeCount(state: ChallengesLike | null | undefined): number {
  if (!state) return 0;
  const weeklies = state.weeklies || (state.weekly ? [state.weekly] : []);
  return [...(state.daily || []), ...weeklies].filter((c) => c && !c.claimed && c.progress >= c.target).length;
}

/** Texte de la pastille : 1 a 9, puis « 9+ ». */
export function challengeBadgeLabel(n: number): string {
  return n > 9 ? '9+' : String(n);
}

let count = 0;
let lastFetch = 0;
const listeners = new Set<() => void>();
const REFRESH_MS = 60_000;

function setCount(n: number) {
  if (n === count) return;
  count = n;
  listeners.forEach((l) => l());
}

/** A appeler avec la reponse de /api/challenges quand on l'a deja. */
export function setChallengeBadgeFrom(state: ChallengesLike | null | undefined): void {
  lastFetch = Date.now();
  setCount(readyChallengeCount(state));
}

/** Recharge le compte (au plus une fois par minute, sauf `force`). */
export function refreshChallengeBadge(force = false): void {
  if (!force && Date.now() - lastFetch < REFRESH_MS) return;
  lastFetch = Date.now();
  fetch('/api/challenges', { headers: authHeaders() })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (d) setCount(readyChallengeCount(d)); })
    .catch(() => { /* hors ligne : on garde le dernier compte */ });
}

/** Vide la pastille (deconnexion). */
export function resetChallengeBadge(): void {
  lastFetch = 0;
  setCount(0);
}

function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }

export function useChallengeBadge(): number {
  return useSyncExternalStore(subscribe, () => count, () => count);
}

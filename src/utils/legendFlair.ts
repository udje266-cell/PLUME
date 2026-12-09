/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Effet « legende » (nom en or + cadre dore) d'un membre. Le statut est mis
 * en cache (memoire + stockage local) pour s'afficher DES le premier rendu,
 * sans passer par le noir le temps de la requete ; il est ensuite rafraichi.
 */

import { useEffect, useState } from 'react';
import { authHeaders } from './auth';

const memory = new Map<string, boolean>();
const inflight = new Map<string, Promise<boolean>>();
const fetchedAt = new Map<string, number>();
const FRESH_MS = 5 * 60 * 1000;
const key = (id: string) => `plume_legend_flair_v1_${id}`;

export function cachedLegendFlair(userId: string): boolean {
  if (memory.has(userId)) return memory.get(userId)!;
  try { return localStorage.getItem(key(userId)) === '1'; } catch { return false; }
}

export function setCachedLegendFlair(userId: string, on: boolean): void {
  memory.set(userId, on);
  try { localStorage.setItem(key(userId), on ? '1' : '0'); } catch { /* stockage indisponible */ }
  window.dispatchEvent(new CustomEvent('plume:legend-flair', { detail: { userId, on } }));
}

function fetchLegendFlair(userId: string): Promise<boolean> {
  const pending = inflight.get(userId);
  if (pending) return pending;
  const last = fetchedAt.get(userId);
  if (last && Date.now() - last < FRESH_MS) return Promise.resolve(cachedLegendFlair(userId));
  fetchedAt.set(userId, Date.now());
  const p = fetch(`/api/users/${encodeURIComponent(userId)}/legendary`, { headers: authHeaders() })
    // Erreur serveur passagere (502 au reveil, 429...) : on GARDE la valeur en
    // cache au lieu d'eteindre l'effet ; un nouvel essai reste possible.
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((data: { flair?: boolean } | null) => {
      const on = data?.flair === true;
      setCachedLegendFlair(userId, on);
      return on;
    })
    .catch(() => { fetchedAt.delete(userId); return cachedLegendFlair(userId); })
    .finally(() => { inflight.delete(userId); });
  inflight.set(userId, p);
  return p;
}

/** Le membre affiche-t-il l'effet legende ? (cache immediat puis rafraichi) */
export function useLegendFlair(userId: string | null | undefined): boolean {
  const [on, setOn] = useState<boolean>(() => (userId ? cachedLegendFlair(userId) : false));
  useEffect(() => {
    if (!userId) { setOn(false); return; }
    setOn(cachedLegendFlair(userId));
    let alive = true;
    fetchLegendFlair(userId).then((v) => { if (alive) setOn(v); });
    const onChange = (e: Event) => {
      const d = (e as CustomEvent<{ userId: string; on: boolean }>).detail;
      if (d?.userId === userId) setOn(d.on);
    };
    window.addEventListener('plume:legend-flair', onChange);
    return () => { alive = false; window.removeEventListener('plume:legend-flair', onChange); };
  }, [userId]);
  return on;
}

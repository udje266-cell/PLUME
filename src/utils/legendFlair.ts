/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Apparence publique d'un membre : effet « legende » (nom en or + cadre dore)
 * et cosmetiques de la boutique equipes (cadre, effet de profil, couleur de
 * pseudo). Mis en cache (memoire + stockage local) pour s'afficher DES le
 * premier rendu, puis rafraichi en arriere-plan.
 */

import { useEffect, useState } from 'react';
import { authHeaders } from './auth';

export interface Cosmetics {
  flair: boolean;
  frame: string | null;
  effect: string | null;
  nameColor: string | null;
  nameplate: string | null;
}

const EMPTY: Cosmetics = { flair: false, frame: null, effect: null, nameColor: null, nameplate: null };
const memory = new Map<string, Cosmetics>();
const inflight = new Map<string, Promise<Cosmetics>>();
const fetchedAt = new Map<string, number>();
const FRESH_MS = 5 * 60 * 1000;
const key = (id: string) => `plume_cosmetics_v1_${id}`;
const EVENT = 'plume:cosmetics';

export function cachedCosmetics(userId: string): Cosmetics {
  const m = memory.get(userId);
  if (m) return m;
  try {
    const raw = localStorage.getItem(key(userId));
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<Cosmetics>) };
    // Compatibilite : ancien cache du seul effet legende.
    if (localStorage.getItem(`plume_legend_flair_v1_${userId}`) === '1') return { ...EMPTY, flair: true };
  } catch { /* stockage indisponible */ }
  return EMPTY;
}

function store(userId: string, c: Cosmetics): void {
  memory.set(userId, c);
  try { localStorage.setItem(key(userId), JSON.stringify(c)); } catch { /* stockage indisponible */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { userId, c } }));
}

export function cachedLegendFlair(userId: string): boolean {
  return cachedCosmetics(userId).flair;
}

export function setCachedLegendFlair(userId: string, on: boolean): void {
  store(userId, { ...cachedCosmetics(userId), flair: on });
}

/** Mise a jour locale immediate (apres avoir equipe un article). */
export function setCachedCosmetics(userId: string, patch: Partial<Cosmetics>): void {
  store(userId, { ...cachedCosmetics(userId), ...patch });
}

function fetchCosmetics(userId: string, force = false): Promise<Cosmetics> {
  const pending = inflight.get(userId);
  if (pending) return pending;
  const last = fetchedAt.get(userId);
  if (!force && last && Date.now() - last < FRESH_MS) return Promise.resolve(cachedCosmetics(userId));
  fetchedAt.set(userId, Date.now());
  const p = fetch(`/api/users/${encodeURIComponent(userId)}/legendary`, { headers: authHeaders() })
    // Erreur serveur passagere (502 au reveil, 429...) : on GARDE le cache.
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((data: { flair?: boolean; cosmetics?: Partial<Cosmetics> } | null) => {
      const c: Cosmetics = {
        flair: data?.flair === true,
        frame: data?.cosmetics?.frame || null,
        effect: data?.cosmetics?.effect || null,
        nameColor: data?.cosmetics?.nameColor || null,
        nameplate: data?.cosmetics?.nameplate || null,
      };
      store(userId, c);
      return c;
    })
    .catch(() => { fetchedAt.delete(userId); return cachedCosmetics(userId); })
    .finally(() => { inflight.delete(userId); });
  inflight.set(userId, p);
  return p;
}

/** Force un rafraichissement (apres un changement de reglage). */
export function refreshCosmetics(userId: string): Promise<Cosmetics> {
  return fetchCosmetics(userId, true);
}

export function useCosmetics(userId: string | null | undefined): Cosmetics {
  const [c, setC] = useState<Cosmetics>(() => (userId ? cachedCosmetics(userId) : EMPTY));
  useEffect(() => {
    if (!userId) { setC(EMPTY); return; }
    setC(cachedCosmetics(userId));
    let alive = true;
    fetchCosmetics(userId).then((v) => { if (alive) setC(v); });
    const onChange = (e: Event) => {
      const d = (e as CustomEvent<{ userId: string; c: Cosmetics }>).detail;
      if (d?.userId === userId) setC(d.c);
    };
    window.addEventListener(EVENT, onChange);
    return () => { alive = false; window.removeEventListener(EVENT, onChange); };
  }, [userId]);
  return c;
}

/** Le membre affiche-t-il l'effet legende ? */
export function useLegendFlair(userId: string | null | undefined): boolean {
  return useCosmetics(userId).flair;
}

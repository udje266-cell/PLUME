/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Etat de la boutique du membre connecte (solde, articles possedes et
 * equipes), partage entre les ecrans et rafraichi apres chaque achat.
 */

import { useEffect, useState } from 'react';
import { authHeaders } from './auth';
import type { Equipped } from './shopCatalog';

export interface ShopState {
  plumes: number;
  owned: string[];
  equipped: Equipped;
  onSale: string[];
  featuredRotation: number;
  weekEndsAt: string;
  month: { claimed: number; total: number; unlocked: boolean };
}

const EVENT = 'plume:shop-changed';
const STORAGE = 'plume_shop_state_v1';
let cached: ShopState | null = null;
let pending: Promise<ShopState | null> | null = null;

function readStored(): ShopState | null {
  try { const raw = localStorage.getItem(STORAGE); return raw ? (JSON.parse(raw) as ShopState) : null; } catch { return null; }
}

export function setShopState(next: ShopState): void {
  cached = next;
  try { localStorage.setItem(STORAGE, JSON.stringify(next)); } catch { /* indisponible */ }
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function refreshShop(): Promise<ShopState | null> {
  if (pending) return pending;
  pending = fetch('/api/shop', { headers: authHeaders() })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((d: ShopState) => { setShopState(d); return d; })
    .catch(() => cached ?? readStored())
    .finally(() => { pending = null; });
  return pending;
}

/** Vide l'etat (deconnexion / changement de compte). */
export function clearShopState(): void {
  cached = null;
  try { localStorage.removeItem(STORAGE); } catch { /* indisponible */ }
}

export function useShop(): ShopState | null {
  const [state, setState] = useState<ShopState | null>(() => cached ?? readStored());
  useEffect(() => {
    const on = () => setState(cached);
    window.addEventListener(EVENT, on);
    refreshShop();
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return state;
}

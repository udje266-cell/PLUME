/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * La BOUTIQUE est un mythe : aucun bouton ne la montre. Elle s'ouvre par des
 * gestes secrets :
 *  - toucher 7 fois de suite le numero de version (menu lateral) ;
 *  - appuyer longuement (1,6 s) sur le logo PLUME de l'en-tete.
 * Des murmures guident celui qui s'approche du secret.
 */

import { useEffect, useRef, useState } from 'react';
import i18n from '../i18n';
import { showToast } from './native';
import { authHeaders } from './auth';
import { refreshShop } from './shopStore';

export const SHOP_OPEN_EVENT = 'plume:open-shop';
const FOUND_EVENT = 'plume:shop-found';

/** Le secret est propre a chaque compte, meme sur un telephone partage. */
function foundKey(): string {
  let id = '';
  try { id = JSON.parse(localStorage.getItem('plume_current_user') || '{}')?.id || ''; } catch { id = ''; }
  return `plume_shop_found:${id || 'anon'}`;
}
const TAPS_NEEDED = 7;
const TAP_WINDOW_MS = 900;
const LONG_PRESS_MS = 15_000;

export function openSecretShop(): void {
  let first = false;
  try {
    first = localStorage.getItem(foundKey()) !== '1';
    localStorage.setItem(foundKey(), '1');
  } catch { /* stockage indisponible */ }
  if (first) {
    showToast(i18n.t('misc:shop.secret.found'));
    window.dispatchEvent(new Event(FOUND_EVENT));
    claimDiscoveryBonus();
  }
  window.dispatchEvent(new Event(SHOP_OPEN_EVENT));
}

export interface SecretState { unlocked: boolean; tapsDone: boolean }
export const SECRET_EVENT = 'plume:secret-changed';

export function fetchSecret(): Promise<SecretState | null> {
  return fetch('/api/secret', { headers: authHeaders() }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
}

/**
 * PREMIER ACTE : toucher EXACTEMENT 7 fois la version de l'appli. Le compte
 * est juge quand les touches s'arretent : 6 ou 8 touches ne font rien. L'acte
 * est enregistre par le serveur pour ce compte seulement.
 */
export function useSecretTaps(): () => void {
  const count = useRef(0);
  const last = useRef(0);
  const timer = useRef<number | null>(null);
  const judge = () => {
    const n = count.current;
    count.current = 0;
    if (n !== TAPS_NEEDED) return;
    fetch('/api/secret/taps', { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: (SecretState & { first?: boolean }) | null) => {
        if (!d) return;
        showToast(i18n.t('misc:shop.secret.sign'));
        window.dispatchEvent(new Event(SECRET_EVENT));
      })
      .catch(() => {});
  };
  return () => {
    const now = Date.now();
    count.current = now - last.current < TAP_WINDOW_MS ? count.current + 1 : 1;
    last.current = now;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(judge, TAP_WINDOW_MS);
  };
}

/** Appui long : renvoie les gestionnaires a poser sur l'element. */
export function useSecretLongPress() {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const cancel = () => { if (timer.current) window.clearTimeout(timer.current); timer.current = null; };
  return {
    onPointerDown: () => {
      fired.current = false;
      cancel();
      timer.current = window.setTimeout(() => {
        fired.current = true;
        // Le marchand ne recoit que ceux qui ont accompli le premier acte.
        fetchSecret().then((st) => { if (st?.tapsDone) openSecretShop(); });
      }, LONG_PRESS_MS);
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    /** A appeler dans onClick : ignore le clic qui termine un appui long. */
    consumedLongPress: () => { const f = fired.current; fired.current = false; return f; },
  };
}

/** Le compte connecte a-t-il deja decouvert le secret ? */
export function useShopFound(): boolean {
  const read = () => { try { return localStorage.getItem(foundKey()) === '1'; } catch { return false; } };
  // Relu a chaque rendu : changer de compte change aussitot la reponse.
  const [, setTick] = useState(0);
  const found = read();
  useEffect(() => {
    const on = () => setTick((n) => n + 1);
    window.addEventListener(FOUND_EVENT, on);
    return () => window.removeEventListener(FOUND_EVENT, on);
  }, []);
  return found;
}

/** Bonus de 5000 Plumes a la premiere decouverte (le serveur ne le verse qu'une fois). */
function claimDiscoveryBonus(): void {
  fetch('/api/shop/discover', { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { granted?: boolean; bonus?: number } | null) => {
      if (!d?.granted) return;
      showToast(i18n.t('misc:shop.secret.bonus', { n: (d.bonus || 0).toLocaleString(i18n.language) }));
      refreshShop();
    })
    .catch(() => { /* reessaye a la prochaine decouverte sur un autre appareil */ });
}

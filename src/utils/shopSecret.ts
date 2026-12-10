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

const TAPS_NEEDED = 7;
/** Temps max entre deux touches pour qu'elles comptent dans la meme serie. */
const TAP_WINDOW_MS = 1400;
/** Pause apres la derniere touche avant de juger la serie. */
const TAP_JUDGE_MS = 1500;
const LONG_PRESS_MS = 15_000;

export function openSecretShop(): void {
  // Le serveur dit si c'est la premiere decouverte de CE compte (et verse le
  // bonus une seule fois, meme si l'acces a ete remis a zero).
  fetch('/api/shop/discover', { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { first?: boolean; pack?: boolean; granted?: boolean; bonus?: number } | null) => {
      if (d) { writeFoundCache(); window.dispatchEvent(new Event(FOUND_EVENT)); }
      if (d?.first) {
        showToast(i18n.t('misc:shop.secret.found'));
        if (d.pack) window.setTimeout(() => showToast(i18n.t('misc:shop.secret.gift')), 2600);
        window.dispatchEvent(new Event(FOUND_EVENT));
      }
      if (d?.granted) {
        showToast(i18n.t('misc:shop.secret.bonus', { n: (d.bonus || 0).toLocaleString(i18n.language) }));
        refreshShop();
      }
    })
    .catch(() => {});
  window.dispatchEvent(new Event(SHOP_OPEN_EVENT));
}

export interface SecretState { unlocked: boolean; tapsDone: boolean; found?: boolean; admin?: boolean }
export const SECRET_EVENT = 'plume:secret-changed';

export function fetchSecret(): Promise<SecretState | null> {
  return fetch('/api/secret', { headers: authHeaders() }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
}

/**
 * PREMIER ACTE : toucher EXACTEMENT 7 fois la version de l'appli. Le compte
 * est juge quand les touches s'arretent : 6 ou 8 touches ne font rien. L'acte
 * est enregistre par le serveur pour ce compte seulement.
 */
export function useSecretTaps(): (e?: { currentTarget?: EventTarget | null }) => void {
  const count = useRef(0);
  const last = useRef(0);
  const timer = useRef<number | null>(null);
  const judge = () => {
    const n = count.current;
    count.current = 0;
    if (n !== TAPS_NEEDED) return;
    fetch('/api/secret/taps', { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' } })
      .then(async (r) => {
        if (r.ok) return r.json();
        const e = await r.json().catch(() => ({}));
        showToast(e.error || i18n.t('misc:shop.secret.fail'));
        return null;
      })
      .then((d: (SecretState & { first?: boolean }) | null) => {
        if (!d) return;
        showToast(i18n.t('misc:shop.secret.sign'));
        window.dispatchEvent(new Event(SECRET_EVENT));
      })
      .catch(() => {});
  };
  return (e?: { currentTarget?: EventTarget | null }) => {
    const now = Date.now();
    count.current = now - last.current < TAP_WINDOW_MS ? count.current + 1 : 1;
    last.current = now;
    // Petit frisson a chaque touche (sans jamais reveler le nombre).
    const el = e?.currentTarget as HTMLElement | null | undefined;
    if (el?.animate) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 160 });
    try { navigator.vibrate?.(8); } catch { /* sans vibreur */ }
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(judge, TAP_JUDGE_MS);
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
        // Seule vibration de l'appui : pile a la 15e seconde.
        try { navigator.vibrate?.([30, 60, 90]); } catch { /* sans vibreur */ }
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
  // Une fois decouverte, la boutique reste A JAMAIS dans le volet : le serveur
  // fait foi, et le telephone garde aussi la trace (par compte) pour qu'elle
  // ne disparaisse jamais, meme hors ligne ou pendant une mise a jour.
  const [found, setFound] = useState<boolean>(() => readFoundCache());
  useEffect(() => {
    const refresh = () => {
      if (readFoundCache()) setFound(true);
      fetchSecret().then((st) => { if (st?.found) { writeFoundCache(); setFound(true); } });
    };
    refresh();
    window.addEventListener(FOUND_EVENT, refresh);
    window.addEventListener(SECRET_EVENT, refresh);
    return () => { window.removeEventListener(FOUND_EVENT, refresh); window.removeEventListener(SECRET_EVENT, refresh); };
  }, []);
  return found;
}

function foundCacheKey(): string {
  let id = '';
  try { id = JSON.parse(localStorage.getItem('plume_current_user') || '{}')?.id || ''; } catch { id = ''; }
  return id ? `plume_shop_found_forever:${id}` : '';
}
function readFoundCache(): boolean {
  const k = foundCacheKey();
  try { return !!k && localStorage.getItem(k) === '1'; } catch { return false; }
}
function writeFoundCache(): void {
  const k = foundCacheKey();
  try { if (k) localStorage.setItem(k, '1'); } catch { /* stockage indisponible */ }
}


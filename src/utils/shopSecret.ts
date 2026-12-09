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

import { useRef } from 'react';
import i18n from '../i18n';
import { showToast } from './native';

export const SHOP_OPEN_EVENT = 'plume:open-shop';
const TAPS_NEEDED = 7;
const TAP_WINDOW_MS = 900;
const LONG_PRESS_MS = 1600;

export function openSecretShop(): void {
  let first = false;
  try {
    first = localStorage.getItem('plume_shop_found') !== '1';
    localStorage.setItem('plume_shop_found', '1');
  } catch { /* stockage indisponible */ }
  if (first) showToast(i18n.t('misc:shop.secret.found'));
  window.dispatchEvent(new Event(SHOP_OPEN_EVENT));
}

/** Toucher N fois de suite (rapidement) pour ouvrir la boutique. */
export function useSecretTaps(): () => void {
  const count = useRef(0);
  const last = useRef(0);
  return () => {
    const now = Date.now();
    count.current = now - last.current < TAP_WINDOW_MS ? count.current + 1 : 1;
    last.current = now;
    const left = TAPS_NEEDED - count.current;
    if (left <= 0) { count.current = 0; openSecretShop(); return; }
    if (left <= 3) showToast(i18n.t(`misc:shop.secret.w${left}`));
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
      timer.current = window.setTimeout(() => { fired.current = true; openSecretShop(); }, LONG_PRESS_MS);
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    /** A appeler dans onClick : ignore le clic qui termine un appui long. */
    consumedLongPress: () => { const f = fired.current; fired.current = false; return f; },
  };
}

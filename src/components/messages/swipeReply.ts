/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Glisser une bulle vers la droite pour y repondre (comme sur WhatsApp).
 * La bulle suit le doigt avec un peu de resistance, une fleche de reponse
 * apparait a gauche ; au-dela du seuil, relacher ouvre la reponse.
 * Le geste ne prend la main que s'il est clairement horizontal : le defilement
 * vertical de la conversation reste intact.
 */

import type React from 'react';

/** Distance (px, apres resistance) a partir de laquelle relacher repond. */
export const SWIPE_REPLY_THRESHOLD = 56;
const SWIPE_MAX = 84;

/** Decale la bulle en fonction du trajet du doigt (resistance + butee). */
export function swipeOffset(dx: number): number {
  if (dx <= 0) return 0;
  return Math.min(SWIPE_MAX, Math.round(dx * 0.55));
}

/** Decide, apres quelques pixels, si le geste est un glisse horizontal vers la droite. */
export function swipeDirection(dx: number, dy: number): 'reply' | 'other' | null {
  if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return null;
  return dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.3 ? 'reply' : 'other';
}

interface Gesture { x: number; y: number; dir: 'reply' | 'other' | null; offset: number }
const gestures = new WeakMap<HTMLElement, Gesture>();

function reset(el: HTMLElement) {
  el.style.transition = 'transform 180ms ease-out';
  el.style.transform = '';
  el.style.removeProperty('--swipe-p');
  delete el.dataset.swipe;
  gestures.delete(el);
}

/**
 * Gestionnaires tactiles d'une bulle : appui long (menu d'actions) +
 * glisser vers la droite pour repondre.
 */
export function swipeReplyHandlers(opts: { onReply: () => void; onLongPressStart: () => void; onLongPressCancel: () => void }) {
  return {
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => {
      const t = e.touches[0];
      opts.onLongPressStart();
      if (!t || e.touches.length > 1) return;
      gestures.set(e.currentTarget, { x: t.clientX, y: t.clientY, dir: null, offset: 0 });
    },
    onTouchMove: (e: React.TouchEvent<HTMLElement>) => {
      opts.onLongPressCancel();
      const el = e.currentTarget;
      const g = gestures.get(el);
      const t = e.touches[0];
      if (!g || !t) return;
      const dx = t.clientX - g.x;
      const dy = t.clientY - g.y;
      if (g.dir === null) g.dir = swipeDirection(dx, dy);
      if (g.dir !== 'reply') return;
      g.offset = swipeOffset(dx);
      el.style.transition = 'none';
      el.style.transform = g.offset ? `translateX(${g.offset}px)` : '';
      el.style.setProperty('--swipe-p', String(Math.min(1, g.offset / SWIPE_REPLY_THRESHOLD)));
      const ready = g.offset >= SWIPE_REPLY_THRESHOLD;
      if (ready && el.dataset.swipe !== 'ready') {
        try { navigator.vibrate?.(12); } catch { /* pas de vibreur */ }
      }
      el.dataset.swipe = ready ? 'ready' : 'on';
    },
    onTouchEnd: (e: React.TouchEvent<HTMLElement>) => {
      opts.onLongPressCancel();
      const el = e.currentTarget;
      const g = gestures.get(el);
      if (g && g.dir === 'reply' && g.offset >= SWIPE_REPLY_THRESHOLD) opts.onReply();
      reset(el);
    },
    onTouchCancel: (e: React.TouchEvent<HTMLElement>) => {
      opts.onLongPressCancel();
      reset(e.currentTarget);
    },
  };
}

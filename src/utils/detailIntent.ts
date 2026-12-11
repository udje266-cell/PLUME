/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Appui long sur un livre = ouvrir directement sa FICHE de lecture (meme si la
 * lecture est commencee). Un seul ecouteur pour toute l'appli : l'appui long
 * arme une « intention fiche », consommee par le clic qui suit sur le livre.
 */

const LONG_PRESS_MS = 520;
const INTENT_TTL_MS = 1500;
const MOVE_SLOP_PX = 12;

let intentUntil = 0;

/** Vrai (une seule fois) si le clic courant suit un appui long. */
export function consumeDetailIntent(): boolean {
  const on = Date.now() < intentUntil;
  intentUntil = 0;
  return on;
}

/** A appeler une fois au demarrage. */
export function installStoryLongPress(): () => void {
  let timer: number | null = null;
  let start: { x: number; y: number } | null = null;
  const cancel = () => { if (timer) window.clearTimeout(timer); timer = null; start = null; };
  const down = (e: PointerEvent) => {
    cancel();
    // Seulement sur un element cliquable (carte ou couverture de livre).
    if (!(e.target as Element | null)?.closest?.('button, [role="button"], a')) return;
    start = { x: e.clientX, y: e.clientY };
    timer = window.setTimeout(() => {
      intentUntil = Date.now() + INTENT_TTL_MS;
      try { navigator.vibrate?.(15); } catch { /* sans vibreur */ }
    }, LONG_PRESS_MS);
  };
  const move = (e: PointerEvent) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_SLOP_PX) cancel();
  };
  const ctx = (e: Event) => { if (Date.now() < intentUntil) e.preventDefault(); };
  window.addEventListener('pointerdown', down, true);
  window.addEventListener('pointermove', move, true);
  const up = () => { if (timer) cancel(); };
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', cancel, true);
  window.addEventListener('contextmenu', ctx, true);
  return () => {
    window.removeEventListener('pointerdown', down, true);
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', cancel, true);
    window.removeEventListener('contextmenu', ctx, true);
  };
}

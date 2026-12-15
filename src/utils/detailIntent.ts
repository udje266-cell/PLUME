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
  let pressed: HTMLElement | null = null;
  // Apres un appui long, le vrai clic (s'il arrive) est ignore : la fiche est
  // deja ouverte par le clic que l'on declenche nous-memes.
  let swallowUntil = 0;
  const fire = () => {
    const target = pressed;
    if (timer) window.clearTimeout(timer);
    timer = null; start = null; pressed = null;
    if (!target || !target.isConnected) return;
    try { navigator.vibrate?.(15); } catch { /* sans vibreur */ }
    // Android (APK) n'envoie AUCUN clic apres un appui long : on le declenche
    // tout de suite, avec l'intention « fiche » armee.
    intentUntil = Date.now() + INTENT_TTL_MS;
    target.click();
    intentUntil = 0;
    swallowUntil = Date.now() + INTENT_TTL_MS;
  };
  const cancel = () => { if (timer) window.clearTimeout(timer); timer = null; start = null; pressed = null; };
  const down = (e: PointerEvent) => {
    cancel();
    if (e.button !== 0) return; // clic droit de souris : menu habituel
    // Seulement sur un element cliquable qui montre une couverture (livre).
    const el = (e.target as Element | null)?.closest?.('button, [role="button"], a') as HTMLElement | null;
    if (!el || !el.querySelector('img')) return;
    start = { x: e.clientX, y: e.clientY };
    pressed = el;
    timer = window.setTimeout(fire, LONG_PRESS_MS);
  };
  const move = (e: PointerEvent) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_SLOP_PX) cancel();
  };
  const swallowing = () => Date.now() < swallowUntil;
  // Android signale l'appui long par un « contextmenu » (souvent avant notre
  // minuterie, puis un pointercancel) : on ouvre la fiche a ce moment-la.
  const ctx = (e: Event) => {
    if (timer) { e.preventDefault(); fire(); return; }
    if (swallowing()) e.preventDefault();
  };
  const click = (e: MouseEvent) => {
    if (e.isTrusted && swallowing()) { swallowUntil = 0; e.preventDefault(); e.stopPropagation(); }
  };
  const up = () => { if (timer) cancel(); };
  window.addEventListener('pointerdown', down, true);
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', cancel, true);
  window.addEventListener('contextmenu', ctx, true);
  window.addEventListener('click', click, true);
  return () => {
    cancel();
    window.removeEventListener('pointerdown', down, true);
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', cancel, true);
    window.removeEventListener('contextmenu', ctx, true);
    window.removeEventListener('click', click, true);
  };
}

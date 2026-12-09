/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Rendu des cosmetiques de la boutique : cadres de photo (anneau dessine
 * autour de l'avatar), effets de profil (particules sur la banniere) et
 * classes des couleurs de pseudo. Dessins statiques, aucune donnee externe.
 */

import type React from 'react';

const ring = (inner: string, spin = false) =>
  `<g${spin ? ' class="plume-frame-spin"' : ''}>${inner}</g>`;

const around = (n: number, r: number, f: (x: number, y: number, i: number, a: number) => string) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return f(50 + r * Math.cos(a), 50 + r * Math.sin(a), i, (a * 180) / Math.PI);
  }).join('');

/** Anneaux des cadres (viewBox 0 0 100 100, l'avatar occupe le cercle r=42). */
export const FRAME_ART: Record<string, string> = {
  frame_ivy: ring(`<circle cx="50" cy="50" r="46" fill="none" stroke="#2F855A" stroke-width="4"/>${around(14, 46, (x, y, i, a) => `<ellipse cx="${x}" cy="${y}" rx="5.5" ry="3" fill="${i % 2 ? '#48BB78' : '#38A169'}" transform="rotate(${a + 40} ${x} ${y})"/>`)}`),
  frame_quill: ring(`<circle cx="50" cy="50" r="46" fill="none" stroke="#B9A2F1" stroke-width="3" stroke-dasharray="7 5"/><path d="M88 26 Q99 10 97 3 Q85 12 82 25Z" fill="#7C3AED"/><path d="M12 74 Q1 90 3 97 Q15 88 18 75Z" fill="#7C3AED"/>`, true),
  frame_neon: ring(`<circle cx="50" cy="50" r="46" fill="none" stroke="#C084FC" stroke-width="4" class="plume-frame-glow"/>`),
  frame_flowers: ring(around(12, 46, (x, y, i) => `<circle cx="${x}" cy="${y}" r="5" fill="${['#F472B6', '#FDE68A', '#FB7185'][i % 3]}"/><circle cx="${x}" cy="${y}" r="1.8" fill="#fff"/>`)),
  frame_amethyst: ring(`<defs><linearGradient id="pfa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE9A8"/><stop offset=".5" stop-color="#E8B23A"/><stop offset="1" stop-color="#7C3AED"/></linearGradient></defs><circle cx="50" cy="50" r="46" fill="none" stroke="url(#pfa)" stroke-width="6"/>${around(4, 46, (x, y) => `<path d="M${x} ${y - 5} L${x + 4} ${y} L${x} ${y + 5} L${x - 4} ${y}Z" fill="#7C3AED" stroke="#FFE9A8" stroke-width="1"/>`)}`, true),
  frame_fireflies: ring(`<circle cx="50" cy="50" r="46" fill="none" stroke="#1E3A5F" stroke-width="4"/>${around(9, 47, (x, y, i) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#FDE68A" class="plume-twinkle" style="animation-delay:${-i * 0.35}s"/>`)}`),
  frame_snow: ring(`<circle cx="50" cy="50" r="46" fill="none" stroke="#BAE6FD" stroke-width="4"/>${around(8, 46, (x, y) => `<g stroke="#fff" stroke-width="1.4"><path d="M${x - 4} ${y} H${x + 4}M${x} ${y - 4} V${y + 4}M${x - 3} ${y - 3} L${x + 3} ${y + 3}M${x - 3} ${y + 3} L${x + 3} ${y - 3}"/></g>`)}`, true),
  frame_ember: ring(`<circle cx="50" cy="50" r="46" fill="none" stroke="#C2410C" stroke-width="4" class="plume-frame-glow-ember"/>${around(10, 47, (x, y, i) => `<circle cx="${x}" cy="${y}" r="2" fill="#FDBA74" class="plume-twinkle" style="animation-delay:${-i * 0.25}s"/>`)}`),
};

/** Couleurs de pseudo : classe CSS (degrade anime, voir index.css). */
export const NAME_COLOR_CLASS: Record<string, string> = {
  name_aurora: 'plume-name-aurora',
  name_amethyst: 'plume-name-amethyst',
  name_ember: 'plume-name-ember',
};

/** Cadre dessine autour d'un avatar : a placer dans un parent `relative`. */
export function AvatarFrame({ frame }: { frame: string | null | undefined }) {
  const art = frame ? FRAME_ART[frame] : null;
  if (!art) return null;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      className="pointer-events-none absolute -inset-[9%] w-[118%] h-[118%] overflow-visible z-10"
      // Dessin statique defini ci-dessus.
      dangerouslySetInnerHTML={{ __html: art }}
    />
  );
}

const PARTICLE: Record<string, { n: number; style: (i: number) => React.CSSProperties; className: string }> = {
  effect_petals: { n: 14, className: 'plume-fx-petal', style: (i) => ({ left: `${(i * 7.3) % 100}%`, animationDuration: `${5 + (i % 4)}s`, animationDelay: `${-i * 0.7}s` }) },
  effect_stars: { n: 26, className: 'plume-fx-star', style: (i) => ({ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 100}%`, animationDelay: `${-i * 0.3}s` }) },
  effect_fireflies: { n: 18, className: 'plume-fx-firefly', style: (i) => ({ left: `${(i * 29) % 100}%`, top: `${(i * 41) % 100}%`, animationDelay: `${-i * 0.4}s` }) },
  effect_snow: { n: 24, className: 'plume-fx-snow', style: (i) => ({ left: `${(i * 4.3) % 100}%`, animationDuration: `${6 + (i % 5)}s`, animationDelay: `${-i * 0.5}s` }) },
  effect_embers: { n: 18, className: 'plume-fx-ember', style: (i) => ({ left: `${(i * 5.7) % 100}%`, animationDuration: `${4 + (i % 4)}s`, animationDelay: `${-i * 0.45}s` }) },
};

/** Effet de profil : particules animees par-dessus la banniere. */
export function ProfileEffect({ effect }: { effect: string | null | undefined }) {
  const fx = effect ? PARTICLE[effect] : null;
  if (!fx) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-[5]">
      {Array.from({ length: fx.n }, (_, i) => <span key={i} className={fx.className} style={fx.style(i)} />)}
    </div>
  );
}

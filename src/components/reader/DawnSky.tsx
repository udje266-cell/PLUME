/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Liseuse Premiere aube : ciel peint derriere le texte. La nuit s'eclaircit a
 * mesure que le chapitre avance (progress 0 -> 1) : les etoiles s'effacent,
 * une lueur puis le soleil montent a l'horizon, et ses rayons apparaissent a
 * la fin. Purement decoratif (aria-hidden, aucun clic).
 */
import { memo } from 'react';

// Etoiles fixes (x %, y %, taille px, delai de scintillement s).
const STARS: Array<[number, number, number, number]> = [
  [6, 8, 2, 0], [14, 22, 1.5, 1.2], [23, 6, 1.5, 2.1], [31, 15, 2, 0.6], [42, 9, 1.5, 2.8], [52, 19, 2, 1.7],
  [61, 5, 1.5, 0.3], [70, 13, 2, 2.4], [79, 7, 1.5, 1.1], [88, 18, 2, 3.0], [95, 10, 1.5, 0.9], [9, 34, 1.5, 2.6],
  [19, 41, 2, 1.4], [37, 31, 1.5, 0.2], [48, 38, 1.5, 2.2], [58, 29, 2, 1.0], [67, 36, 1.5, 3.2], [83, 30, 1.5, 1.8],
  [92, 40, 2, 0.5], [27, 52, 1.5, 2.9], [74, 50, 1.5, 1.5],
];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// Pas de 1/40 : le ciel ne se repeint que quand la lecture avance vraiment,
// pas a chaque pixel de defilement (sinon le WebView Android n'arrive plus a
// dessiner la page a temps et laisse voir le fond clair).
const STEP = 40;

function DawnSky({ progress, base }: { progress: number; base?: string }) {
  const p = Math.round(clamp01(progress) * STEP) / STEP;
  const stars = 1 - p * 0.95;
  const glow = clamp01(p * 1.4);
  const sun = clamp01((p - 0.35) / 0.65);
  const rays = clamp01((p - 0.8) / 0.2);
  return (
    <div aria-hidden="true" className="plume-dawn-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden" style={{ background: base, contain: 'strict', transform: 'translateZ(0)' }}>
      <style>{`
        @keyframes plume-dawn-twinkle { 0%, 100% { opacity: .35 } 50% { opacity: 1 } }
        @keyframes plume-dawn-rays { to { transform: translateX(-50%) rotate(360deg) } }
        .plume-dawn-star { animation: plume-dawn-twinkle 3.6s ease-in-out infinite; }
        .plume-dawn-rays { animation: plume-dawn-rays 90s linear infinite; }
        @media (prefers-reduced-motion: reduce) { .plume-dawn-star, .plume-dawn-rays { animation: none; } }
      `}</style>
      {/* Les etoiles s'effacent avec la lecture. */}
      <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: stars }}>
        {STARS.map(([x, y, s, d], i) => (
          <i key={i} className="plume-dawn-star absolute block rounded-full" style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, background: '#FFF4DC', boxShadow: '0 0 4px rgba(255,231,163,.7)', animationDelay: `${d}s` }} />
        ))}
      </div>
      {/* Lueur de l'aube, de plus en plus chaude et haute. */}
      <div
        className="absolute inset-x-0 bottom-0 transition-[opacity,height] duration-700"
        style={{
          height: `${38 + glow * 34}%`,
          opacity: glow,
          background: 'linear-gradient(0deg, rgba(246,168,107,.34) 0%, rgba(232,120,154,.22) 38%, rgba(74,44,107,.14) 72%, rgba(74,44,107,0) 100%)',
        }}
      />
      {/* Rayons, a la fin du chapitre (montes seulement quand ils se voient). */}
      {rays > 0 && <div
        className="plume-dawn-rays absolute left-1/2 rounded-full transition-opacity duration-1000"
        style={{
          bottom: `${-60 + sun * 18}vmax`, width: '140vmax', height: '140vmax', opacity: rays * 0.5,
          transform: 'translateX(-50%)',
          background: 'repeating-conic-gradient(from 0deg, rgba(255,210,122,.16) 0deg 4deg, rgba(255,210,122,0) 4deg 15deg)',
          maskImage: 'radial-gradient(circle, #000 18%, transparent 62%)',
          WebkitMaskImage: 'radial-gradient(circle, #000 18%, transparent 62%)',
          willChange: 'transform',
        }}
      />}
      {/* Le soleil se leve a l'horizon. */}
      <div
        className="absolute left-1/2 rounded-full transition-[bottom,opacity] duration-700"
        style={{
          width: '46vmin', height: '46vmin', bottom: `${-40 + sun * 26}vmin`, opacity: 0.25 + sun * 0.6,
          transform: 'translateX(-50%)',
          background: 'radial-gradient(circle, rgba(255,231,163,.85) 0%, rgba(255,210,122,.55) 30%, rgba(246,168,107,.22) 55%, rgba(246,168,107,0) 72%)',
        }}
      />
    </div>
  );
}

export default memo(DawnSky);

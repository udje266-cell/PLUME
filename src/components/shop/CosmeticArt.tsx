/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Rendu des cosmetiques de la boutique : cadres de photo (anneau dessine
 * autour de l'avatar), effets de profil (particules sur la banniere) et
 * classes des couleurs de pseudo. Dessins statiques, aucune donnee externe.
 */

import type React from 'react';
import { useCosmetics } from '../../utils/legendFlair';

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

export const NAMEPLATE_ART: Record<string, string> = {
  plate_library: `<rect width="400" height="70" fill="#2A1659"/><rect x="150" y="12" width="12" height="46" rx="1.5" fill="#7C3AED"/><rect x="166" y="16" width="12" height="42" rx="1.5" fill="#B07A12"/><rect x="182" y="20" width="12" height="38" rx="1.5" fill="#5626A8"/><rect x="198" y="12" width="12" height="46" rx="1.5" fill="#E8B23A"/><rect x="214" y="16" width="12" height="42" rx="1.5" fill="#9B78EA"/><rect x="230" y="20" width="12" height="38" rx="1.5" fill="#7C3AED"/><rect x="246" y="12" width="12" height="46" rx="1.5" fill="#B07A12"/><rect x="262" y="16" width="12" height="42" rx="1.5" fill="#5626A8"/><rect x="278" y="20" width="12" height="38" rx="1.5" fill="#E8B23A"/><rect x="294" y="12" width="12" height="46" rx="1.5" fill="#9B78EA"/><rect x="310" y="16" width="12" height="42" rx="1.5" fill="#7C3AED"/><rect x="326" y="20" width="12" height="38" rx="1.5" fill="#B07A12"/><rect x="342" y="12" width="12" height="46" rx="1.5" fill="#5626A8"/><rect x="358" y="16" width="12" height="42" rx="1.5" fill="#E8B23A"/><rect x="374" y="20" width="12" height="38" rx="1.5" fill="#9B78EA"/><rect x="390" y="12" width="12" height="46" rx="1.5" fill="#7C3AED"/><rect x="140" y="58" width="260" height="5" fill="#B07A12"/><circle cx="330" cy="20" r="30" fill="#E8B23A" opacity=".18" class="plume-plate-glow"/>`,
  plate_rain: `<rect width="400" height="70" fill="#1E293B"/><rect x="250" y="8" width="60" height="40" rx="3" fill="#FDE68A" opacity=".25"/><rect x="0" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:0.8s;animation-delay:0.0s"/><rect x="41" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.1s;animation-delay:-0.1s"/><rect x="82" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.4s;animation-delay:-0.2s"/><rect x="123" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:0.8s;animation-delay:-0.3s"/><rect x="164" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.1s;animation-delay:-0.4s"/><rect x="205" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.4s;animation-delay:-0.5s"/><rect x="246" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:0.8s;animation-delay:-0.6s"/><rect x="287" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.1s;animation-delay:-0.7s"/><rect x="328" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.4s;animation-delay:-0.8s"/><rect x="369" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:0.8s;animation-delay:-0.9s"/><rect x="10" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.1s;animation-delay:-1.0s"/><rect x="51" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.4s;animation-delay:-1.1s"/><rect x="92" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:0.8s;animation-delay:-1.2s"/><rect x="133" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.1s;animation-delay:-1.3s"/><rect x="174" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.4s;animation-delay:-1.4s"/><rect x="215" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:0.8s;animation-delay:-1.5s"/><rect x="256" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.1s;animation-delay:-1.6s"/><rect x="297" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.4s;animation-delay:-1.7s"/><rect x="338" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:0.8s;animation-delay:-1.8s"/><rect x="379" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.1s;animation-delay:-1.9s"/><rect x="20" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.4s;animation-delay:-2.0s"/><rect x="61" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:0.8s;animation-delay:-2.1s"/><rect x="102" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.1s;animation-delay:-2.2s"/><rect x="143" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.4s;animation-delay:-2.3s"/><rect x="184" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:0.8s;animation-delay:-2.4s"/><rect x="225" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.1s;animation-delay:-2.5s"/><rect x="266" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:1.4s;animation-delay:-2.6s"/><rect x="307" y="0" width="1.5" height="12" fill="#93C5FD" opacity=".7" class="plume-plate-fall" style="animation-duration:0.8s;animation-delay:-2.7s"/>`,
  plate_lavender: `<rect width="400" height="70" fill="#E9D5FF"/><circle cx="350" cy="16" r="12" fill="#FEF3C7"/><g class="plume-plate-sway" style="transform-origin:140px 70px;animation-duration:2s;animation-delay:0.0s"><path d="M140 70 V34" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="140" cy="34" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:149px 70px;animation-duration:3s;animation-delay:-0.2s"><path d="M149 70 V39" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="149" cy="39" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:158px 70px;animation-duration:4s;animation-delay:-0.4s"><path d="M158 70 V44" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="158" cy="44" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:167px 70px;animation-duration:2s;animation-delay:-0.6s"><path d="M167 70 V49" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="167" cy="49" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:176px 70px;animation-duration:3s;animation-delay:-0.8s"><path d="M176 70 V34" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="176" cy="34" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:185px 70px;animation-duration:4s;animation-delay:-1.0s"><path d="M185 70 V39" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="185" cy="39" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:194px 70px;animation-duration:2s;animation-delay:-1.2s"><path d="M194 70 V44" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="194" cy="44" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:203px 70px;animation-duration:3s;animation-delay:-1.4s"><path d="M203 70 V49" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="203" cy="49" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:212px 70px;animation-duration:4s;animation-delay:-1.6s"><path d="M212 70 V34" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="212" cy="34" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:221px 70px;animation-duration:2s;animation-delay:-1.8s"><path d="M221 70 V39" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="221" cy="39" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:230px 70px;animation-duration:3s;animation-delay:-2.0s"><path d="M230 70 V44" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="230" cy="44" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:239px 70px;animation-duration:4s;animation-delay:-2.2s"><path d="M239 70 V49" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="239" cy="49" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:248px 70px;animation-duration:2s;animation-delay:-2.4s"><path d="M248 70 V34" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="248" cy="34" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:257px 70px;animation-duration:3s;animation-delay:-2.6s"><path d="M257 70 V39" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="257" cy="39" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:266px 70px;animation-duration:4s;animation-delay:-2.8s"><path d="M266 70 V44" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="266" cy="44" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:275px 70px;animation-duration:2s;animation-delay:-3.0s"><path d="M275 70 V49" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="275" cy="49" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:284px 70px;animation-duration:3s;animation-delay:-3.2s"><path d="M284 70 V34" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="284" cy="34" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:293px 70px;animation-duration:4s;animation-delay:-3.4s"><path d="M293 70 V39" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="293" cy="39" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:302px 70px;animation-duration:2s;animation-delay:-3.6s"><path d="M302 70 V44" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="302" cy="44" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:311px 70px;animation-duration:3s;animation-delay:-3.8s"><path d="M311 70 V49" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="311" cy="49" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:320px 70px;animation-duration:4s;animation-delay:-4.0s"><path d="M320 70 V34" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="320" cy="34" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:329px 70px;animation-duration:2s;animation-delay:-4.2s"><path d="M329 70 V39" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="329" cy="39" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:338px 70px;animation-duration:3s;animation-delay:-4.4s"><path d="M338 70 V44" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="338" cy="44" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:347px 70px;animation-duration:4s;animation-delay:-4.6s"><path d="M347 70 V49" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="347" cy="49" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:356px 70px;animation-duration:2s;animation-delay:-4.8s"><path d="M356 70 V34" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="356" cy="34" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:365px 70px;animation-duration:3s;animation-delay:-5.0s"><path d="M365 70 V39" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="365" cy="39" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:374px 70px;animation-duration:4s;animation-delay:-5.2s"><path d="M374 70 V44" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="374" cy="44" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:383px 70px;animation-duration:2s;animation-delay:-5.4s"><path d="M383 70 V49" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="383" cy="49" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:392px 70px;animation-duration:3s;animation-delay:-5.6s"><path d="M392 70 V34" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="392" cy="34" rx="2.5" ry="6" fill="#8B5CF6"/></g><g class="plume-plate-sway" style="transform-origin:401px 70px;animation-duration:4s;animation-delay:-5.8s"><path d="M401 70 V39" stroke="#4D7C0F" stroke-width="1.5"/><ellipse cx="401" cy="39" rx="2.5" ry="6" fill="#8B5CF6"/></g>`,
  plate_ink: `<rect width="400" height="70" fill="#F5F2FD"/><path d="M170 0 Q180 30 168 70" stroke="#5626A8" stroke-width="6" fill="none" stroke-linecap="round" stroke-dasharray="80" class="plume-plate-ink" style="animation-duration:2s;animation-delay:0.0s"/><path d="M210 0 Q220 30 208 70" stroke="#5626A8" stroke-width="5" fill="none" stroke-linecap="round" stroke-dasharray="80" class="plume-plate-ink" style="animation-duration:3s;animation-delay:-0.4s"/><path d="M250 0 Q260 30 248 70" stroke="#5626A8" stroke-width="4" fill="none" stroke-linecap="round" stroke-dasharray="80" class="plume-plate-ink" style="animation-duration:4s;animation-delay:-0.8s"/><path d="M290 0 Q300 30 288 70" stroke="#5626A8" stroke-width="6" fill="none" stroke-linecap="round" stroke-dasharray="80" class="plume-plate-ink" style="animation-duration:2s;animation-delay:-1.2s"/><path d="M330 0 Q340 30 328 70" stroke="#5626A8" stroke-width="5" fill="none" stroke-linecap="round" stroke-dasharray="80" class="plume-plate-ink" style="animation-duration:3s;animation-delay:-1.6s"/><path d="M370 0 Q380 30 368 70" stroke="#5626A8" stroke-width="4" fill="none" stroke-linecap="round" stroke-dasharray="80" class="plume-plate-ink" style="animation-duration:4s;animation-delay:-2.0s"/>`,
  plate_stars: `<rect width="400" height="70" fill="#0D0A24"/><circle cx="0" cy="0" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:0.00s"/><circle cx="53" cy="37" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-0.15s"/><circle cx="106" cy="4" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-0.30s"/><circle cx="159" cy="41" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-0.45s"/><circle cx="212" cy="8" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-0.60s"/><circle cx="265" cy="45" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-0.75s"/><circle cx="318" cy="12" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-0.90s"/><circle cx="371" cy="49" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-1.05s"/><circle cx="24" cy="16" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-1.20s"/><circle cx="77" cy="53" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-1.35s"/><circle cx="130" cy="20" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-1.50s"/><circle cx="183" cy="57" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-1.65s"/><circle cx="236" cy="24" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-1.80s"/><circle cx="289" cy="61" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-1.95s"/><circle cx="342" cy="28" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-2.10s"/><circle cx="395" cy="65" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-2.25s"/><circle cx="48" cy="32" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-2.40s"/><circle cx="101" cy="69" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-2.55s"/><circle cx="154" cy="36" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-2.70s"/><circle cx="207" cy="3" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-2.85s"/><circle cx="260" cy="40" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-3.00s"/><circle cx="313" cy="7" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-3.15s"/><circle cx="366" cy="44" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-3.30s"/><circle cx="19" cy="11" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-3.45s"/><circle cx="72" cy="48" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-3.60s"/><circle cx="125" cy="15" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-3.75s"/><circle cx="178" cy="52" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-3.90s"/><circle cx="231" cy="19" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-4.05s"/><circle cx="284" cy="56" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-4.20s"/><circle cx="337" cy="23" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-4.35s"/><circle cx="390" cy="60" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-4.50s"/><circle cx="43" cy="27" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-4.65s"/><circle cx="96" cy="64" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-4.80s"/><circle cx="149" cy="31" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-4.95s"/><circle cx="202" cy="68" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-5.10s"/><circle cx="255" cy="35" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-5.25s"/><circle cx="308" cy="2" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-5.40s"/><circle cx="361" cy="39" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-5.55s"/><circle cx="14" cy="6" r="0.8" fill="#fff" class="plume-twinkle" style="animation-delay:-5.70s"/><circle cx="67" cy="43" r="1.8" fill="#fff" class="plume-twinkle" style="animation-delay:-5.85s"/>`,
  plate_embers: `<rect width="400" height="70" fill="#1A0F14"/><ellipse cx="320" cy="80" rx="120" ry="30" fill="#F97316" opacity=".35"/><circle cx="180" cy="70" r="1.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:2s;animation-delay:0.0s"/><circle cx="203" cy="70" r="2.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:3s;animation-delay:-0.3s"/><circle cx="226" cy="70" r="1.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:4s;animation-delay:-0.6s"/><circle cx="249" cy="70" r="2.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:2s;animation-delay:-0.9s"/><circle cx="272" cy="70" r="1.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:3s;animation-delay:-1.2s"/><circle cx="295" cy="70" r="2.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:4s;animation-delay:-1.5s"/><circle cx="318" cy="70" r="1.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:2s;animation-delay:-1.8s"/><circle cx="341" cy="70" r="2.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:3s;animation-delay:-2.1s"/><circle cx="364" cy="70" r="1.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:4s;animation-delay:-2.4s"/><circle cx="387" cy="70" r="2.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:2s;animation-delay:-2.7s"/><circle cx="190" cy="70" r="1.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:3s;animation-delay:-3.0s"/><circle cx="213" cy="70" r="2.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:4s;animation-delay:-3.3s"/><circle cx="236" cy="70" r="1.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:2s;animation-delay:-3.6s"/><circle cx="259" cy="70" r="2.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:3s;animation-delay:-3.9s"/><circle cx="282" cy="70" r="1.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:4s;animation-delay:-4.2s"/><circle cx="305" cy="70" r="2.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:2s;animation-delay:-4.5s"/><circle cx="328" cy="70" r="1.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:3s;animation-delay:-4.8s"/><circle cx="351" cy="70" r="2.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:4s;animation-delay:-5.1s"/><circle cx="374" cy="70" r="1.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:2s;animation-delay:-5.4s"/><circle cx="397" cy="70" r="2.5" fill="#FDBA74" class="plume-plate-rise" style="animation-duration:3s;animation-delay:-5.7s"/>`,
};

/** Couleurs et styles de pseudo : classe CSS (voir index.css). */
export const NAME_COLOR_CLASS: Record<string, string> = {
  name_aurora: 'plume-name-aurora',
  name_amethyst: 'plume-name-amethyst',
  name_ember: 'plume-name-ember',
  name_owl: 'plume-name-owl',
  name_library: 'plume-name-library',
  name_dragon: 'plume-name-dragon',
  name_cat: 'plume-name-cat',
  name_fox: 'plume-name-fox',
  style_handwritten: 'plume-style-handwritten',
  style_calligraphy: 'plume-style-calligraphy',
  style_typewriter: 'plume-style-typewriter',
  style_gothic: 'plume-style-gothic',
  style_rounded: 'plume-style-rounded',
  style_medieval: 'plume-style-medieval',
  style_retro: 'plume-style-retro',
  style_lagoon: 'plume-style-lagoon',
};

/**
 * Plaque de nom : bandeau illustre derriere une ligne (liste de messages,
 * abonnes...). A placer dans un parent `relative isolate overflow-hidden`
 * portant la classe `plume-plate-row` ; l'animation ne joue qu'au toucher.
 */
export function Nameplate({ plate }: { plate: string | null | undefined }) {
  const art = plate ? NAMEPLATE_ART[plate] : null;
  if (!art) return null;
  return (
    <span aria-hidden="true" className="plume-plate pointer-events-none absolute inset-0 -z-10">
      <svg
        viewBox="0 0 400 70"
        preserveAspectRatio="xMaxYMid slice"
        className="w-full h-full block"
        // Dessin statique defini ci-dessus.
        dangerouslySetInnerHTML={{ __html: art }}
      />
      <span className="plume-plate-fade absolute inset-0" />
    </span>
  );
}

type FxSpot = { t: 'glow' | 'book' | 'zzz' | 'spark' | 'eye' | 'owleye'; x: number; y: number; s?: number; rot?: number };
/** Morceau de l'illustration decoupe puis anime (queue, personnage qui glisse...). */
interface MovingPart {
  /** Polygone en % de l'image. */
  poly: string;
  /** Point de pivot (% de l'image). */
  origin: string;
  anim: 'wag';
}
interface ImageFrame {
  /** Centre et rayon du trou (fractions de la largeur de l'image). */
  cx: number; cy: number; r: number;
  /** Points animes poses sur l'illustration. */
  fx: FxSpot[];
  part?: MovingPart;
  /** Tout le decor glisse doucement autour du rond (le cercle reste en place). */
  sway?: boolean;
}

/** Decorations ILLUSTREES (public/cosmetics/frames/<id>.webp) + animations. */
export const IMAGE_FRAMES: Record<string, ImageFrame> = {
  frame_owl: { cx: 0.493, cy: 0.530, r: 0.272, fx: [
    { t: 'glow', x: 0.17, y: 0.47, s: 0.13 }, { t: 'glow', x: 0.86, y: 0.55, s: 0.08 }, { t: 'glow', x: 0.74, y: 0.10, s: 0.10 },
    { t: 'book', x: 0.48, y: 0.79 }, { t: 'owleye', x: 0.449, y: 0.100, s: 0.062, rot: -8 }, { t: 'owleye', x: 0.523, y: 0.080, s: 0.062, rot: -14 },
    { t: 'spark', x: 0.30, y: 0.12 }, { t: 'spark', x: 0.93, y: 0.30 }, { t: 'spark', x: 0.06, y: 0.70 }, { t: 'spark', x: 0.67, y: 0.72 },
  ] },
  frame_library: { cx: 0.493, cy: 0.467, r: 0.322, fx: [
    { t: 'glow', x: 0.21, y: 0.21, s: 0.10 }, { t: 'glow', x: 0.81, y: 0.21, s: 0.10 }, { t: 'glow', x: 0.50, y: 0.08, s: 0.12 },
    { t: 'glow', x: 0.09, y: 0.55, s: 0.07 }, { t: 'glow', x: 0.89, y: 0.55, s: 0.08 }, { t: 'glow', x: 0.90, y: 0.24, s: 0.06 },
    { t: 'book', x: 0.50, y: 0.79 },
    { t: 'spark', x: 0.36, y: 0.06 }, { t: 'spark', x: 0.64, y: 0.06 }, { t: 'spark', x: 0.70, y: 0.78 }, { t: 'spark', x: 0.25, y: 0.76 },
  ] },
  frame_dragon: { cx: 0.507, cy: 0.515, r: 0.278, fx: [
    { t: 'glow', x: 0.17, y: 0.43, s: 0.12 }, { t: 'glow', x: 0.14, y: 0.75, s: 0.07 },
    { t: 'book', x: 0.48, y: 0.77 }, { t: 'eye', x: 0.381, y: 0.163, s: 0.042, rot: -32 },
    { t: 'spark', x: 0.70, y: 0.06 }, { t: 'spark', x: 0.88, y: 0.38 }, { t: 'spark', x: 0.24, y: 0.55 }, { t: 'spark', x: 0.72, y: 0.70 },
  ], part: { poly: '72% 31%, 80% 31%, 80% 41%, 76% 44%, 66% 44%, 66% 37%', origin: '78% 33%', anim: 'wag' } },
  frame_cat: { cx: 0.474, cy: 0.518, r: 0.262, fx: [
    { t: 'glow', x: 0.15, y: 0.49, s: 0.12 }, { t: 'glow', x: 0.17, y: 0.69, s: 0.09 }, { t: 'glow', x: 0.78, y: 0.50, s: 0.06 },
    { t: 'book', x: 0.47, y: 0.78 }, { t: 'zzz', x: 0.40, y: 0.11 },
    { t: 'spark', x: 0.22, y: 0.16 }, { t: 'spark', x: 0.90, y: 0.62 }, { t: 'spark', x: 0.08, y: 0.60 }, { t: 'spark', x: 0.66, y: 0.84 },
  ] },
  frame_fox: { cx: 0.499, cy: 0.548, r: 0.285, fx: [
    { t: 'glow', x: 0.15, y: 0.36, s: 0.10 }, { t: 'glow', x: 0.17, y: 0.73, s: 0.09 },
    { t: 'book', x: 0.45, y: 0.85 }, { t: 'zzz', x: 0.40, y: 0.12 },
    { t: 'spark', x: 0.54, y: 0.30 }, { t: 'spark', x: 0.93, y: 0.52 }, { t: 'spark', x: 0.07, y: 0.62 }, { t: 'spark', x: 0.70, y: 0.88 },
  ], sway: true },
};

/** Masque qui retire du dessin de base la zone animee (evite le double). */
function partHoleMask(poly: string): React.CSSProperties {
  const pts = poly.split(',').map((p) => p.trim().replace(/%/g, '').split(/\s+/).join(',')).join(' ');
  const svg = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><polygon points='${pts}'/></svg>`)}")`;
  return {
    WebkitMaskImage: `${svg}, linear-gradient(#000,#000)`, maskImage: `${svg}, linear-gradient(#000,#000)`,
    WebkitMaskSize: '100% 100%', maskSize: '100% 100%',
    WebkitMaskComposite: 'xor', maskComposite: 'exclude',
  } as React.CSSProperties;
}

function FxLayer({ fx }: { fx: FxSpot[] }) {
  return (
    <>
      {fx.map((f, i) => {
        const pos: React.CSSProperties = { left: `${f.x * 100}%`, top: `${f.y * 100}%`, animationDelay: `${-i * 0.37}s` };
        if (f.t === 'glow') return <span key={i} className="plume-dfx-glow" style={{ ...pos, width: `${(f.s || 0.1) * 100}%`, height: `${(f.s || 0.1) * 100}%` }} />;
        if (f.t === 'eye') return <span key={i} className="plume-dfx-eye" style={{ ...pos, width: `${(f.s || 0.04) * 100}%`, height: `${(f.s || 0.04) * 55}%`, rotate: `${f.rot || 0}deg` }}><i /></span>;
        if (f.t === 'owleye') return <span key={i} className="plume-dfx-owleye" style={{ ...pos, width: `${(f.s || 0.06) * 100}%`, height: `${(f.s || 0.06) * 70}%`, rotate: `${f.rot || 0}deg` }}><i /></span>;
        if (f.t === 'spark') return <span key={i} className="plume-dfx-spark" style={pos}>✦</span>;
        if (f.t === 'zzz') return (
          <span key={i} className="plume-dfx-zzz" style={pos}>
            <i>z</i><i>z</i><i>Z</i>
          </span>
        );
        return (
          <span key={i} className="plume-dfx-book" style={pos}>
            {Array.from({ length: 6 }, (_, k) => <i key={k} style={{ left: `${(k - 2.5) * 30}%`, animationDelay: `${-k * 0.45}s` }} />)}
          </span>
        );
      })}
    </>
  );
}

/** Cadre dessine autour d'un avatar : a placer dans un parent `relative`. */
export function AvatarFrame({ frame }: { frame: string | null | undefined }) {
  const img = frame ? IMAGE_FRAMES[frame] : null;
  if (img && frame) {
    // Taille et position calculees pour que le TROU de l'illustration tombe
    // exactement sur le rond de la photo.
    const size = 100 / (2 * img.r);
    return (
      <span
        aria-hidden="true"
        className={`plume-image-frame pointer-events-none absolute z-10${img.sway ? ' plume-dpart-slide' : ''}`}
        style={{ width: `${size}%`, height: `${size}%`, left: `${50 - img.cx * size}%`, top: `${50 - img.cy * size}%`, transformOrigin: `${img.cx * 100}% ${img.cy * 100}%` }}
      >
        <img
          src={`/cosmetics/frames/${frame}.webp`} alt="" draggable={false}
          className="plume-avatar-frame absolute inset-0 w-full h-full"
          style={img.part ? partHoleMask(img.part.poly) : undefined}
        />
        {img.part && (
          <img
            src={`/cosmetics/frames/${frame}.webp`} alt="" draggable={false}
            className={`plume-avatar-frame plume-dpart-${img.part.anim} absolute inset-0 w-full h-full`}
            style={{ clipPath: `polygon(${img.part.poly})`, transformOrigin: img.part.origin }}
          />
        )}
        <FxLayer fx={img.fx} />
      </span>
    );
  }
  const art = frame ? FRAME_ART[frame] : null;
  if (!art) return null;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      className="plume-avatar-frame pointer-events-none absolute -inset-[9%] w-[118%] h-[118%] overflow-visible z-10"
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

/** Plaque de nom equipee par un membre (chargee depuis son apparence publique). */
export function NameplateFor({ userId }: { userId: string | null | undefined }) {
  const c = useCosmetics(userId);
  return <Nameplate plate={c.nameplate} />;
}

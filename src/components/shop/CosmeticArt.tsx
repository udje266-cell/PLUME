/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Rendu des cosmetiques de la boutique : cadres de photo (anneau dessine
 * autour de l'avatar), effets de profil (particules sur la banniere) et
 * classes des couleurs de pseudo. Dessins statiques, aucune donnee externe.
 */

import { SceneSprites, type SceneSprite } from './SceneSprites';
import type React from 'react';
import { useCosmetics } from '../../utils/legendFlair';
import { cosmeticSrc } from '../../utils/cosmeticAsset';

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


/** Couleurs et styles de pseudo : classe CSS (voir index.css). */
export const NAME_COLOR_CLASS: Record<string, string> = {
  name_aurora: 'plume-name-aurora',
  name_amethyst: 'plume-name-amethyst',
  name_ember: 'plume-name-ember',
  name_ink: 'plume-name-ink',
  name_moon: 'plume-name-moon',
  name_pages: 'plume-name-pages',
  name_candle: 'plume-name-candle',
  name_herb: 'plume-name-herb',
  name_abysses: 'plume-name-abysses',
  name_automne: 'plume-name-automne',
  name_givre: 'plume-name-givre',
  name_rouages: 'plume-name-rouages',
  name_merchant: 'plume-name-merchant',
  name_grimoire: 'plume-name-grimoire',
  name_phoenix: 'plume-name-phoenix',
  name_celestial: 'plume-name-celestial',
  name_rosace: 'plume-name-rosace',
  name_crown: 'plume-name-crown',
  name_fenrir: 'plume-name-fenrir',
  name_mamiwata: 'plume-name-mamiwata',
  name_anansi: 'plume-name-anansi',
  name_baleine: 'plume-name-baleine',
  name_chouette: 'plume-name-chouette',
  name_dawn: 'plume-name-dawn',
  name_griot: 'plume-name-griot',
  name_machine: 'plume-name-machine',
  name_courrier: 'plume-name-courrier',
  name_kitsune: 'plume-name-kitsune',
  name_griffon: 'plume-name-griffon',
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


type FxSpot = { t: 'glow' | 'book' | 'zzz' | 'spark' | 'petal' | 'orbit'; x: number; y: number; s?: number };
/** Morceau de l'illustration decoupe puis anime (queue, personnage qui glisse...). */
interface MovingPart {
  /** Polygone en % de l'image. */
  poly: string;
  /** Point de pivot (% de l'image). */
  origin: string;
  anim: 'wag' | 'quill' | 'drip' | 'twinkle' | 'flutter' | 'flicker' | 'leaf' | 'sprig' | 'wingL' | 'wingR' | 'float' | 'pendulum' | 'bob' | 'tilt' | 'lantern' | 'glint';
  /** Garde le dessin de base dessous (le morceau ne fait que grandir/briller). */
  overlay?: boolean;
}
interface ImageFrame {
  /** Centre et rayon du trou (fractions de la largeur de l'image). */
  cx: number; cy: number; r: number;
  /** Points animes poses sur l'illustration. */
  fx: FxSpot[];
  /** Morceaux decoupes et animes separement. */
  parts?: MovingPart[];
  /** Reflet dore qui balaie le dessin (suit sa forme exacte). */
  shine?: boolean | 'glass';
  /** Tout le decor glisse doucement autour du rond (le cercle reste en place). */
  sway?: boolean;
  /** Calques decoupes et animes (public/cosmetics/frames/<src>.webp). */
  sprites?: SceneSprite[];
}

/** Decorations ILLUSTREES (public/cosmetics/frames/<id>.webp) + animations. */
export const IMAGE_FRAMES: Record<string, ImageFrame> = {
  frame_owl: { cx: 0.516, cy: 0.506, r: 0.261, fx: [
    { t: 'glow', x: 0.17, y: 0.47, s: 0.13 }, { t: 'glow', x: 0.86, y: 0.55, s: 0.08 }, { t: 'glow', x: 0.74, y: 0.10, s: 0.10 },
    { t: 'book', x: 0.49, y: 0.80 }, { t: 'book', x: 0.50, y: 0.15 },
    { t: 'spark', x: 0.30, y: 0.12 }, { t: 'spark', x: 0.93, y: 0.30 }, { t: 'spark', x: 0.06, y: 0.70 }, { t: 'spark', x: 0.67, y: 0.72 },
  ] },
  frame_library: { cx: 0.493, cy: 0.467, r: 0.322, fx: [
    { t: 'glow', x: 0.21, y: 0.21, s: 0.10 }, { t: 'glow', x: 0.81, y: 0.21, s: 0.10 }, { t: 'glow', x: 0.50, y: 0.08, s: 0.12 },
    { t: 'glow', x: 0.09, y: 0.55, s: 0.07 }, { t: 'glow', x: 0.89, y: 0.55, s: 0.08 }, { t: 'glow', x: 0.90, y: 0.24, s: 0.06 },
    { t: 'book', x: 0.50, y: 0.79 },
    { t: 'spark', x: 0.36, y: 0.06 }, { t: 'spark', x: 0.64, y: 0.06 }, { t: 'spark', x: 0.70, y: 0.78 }, { t: 'spark', x: 0.25, y: 0.76 },
  ] },
  frame_dragon: { cx: 0.505, cy: 0.49, r: 0.272, fx: [
    { t: 'glow', x: 0.17, y: 0.43, s: 0.12 }, { t: 'glow', x: 0.14, y: 0.75, s: 0.07 },
    { t: 'book', x: 0.47, y: 0.80 },
    { t: 'spark', x: 0.70, y: 0.06 }, { t: 'spark', x: 0.88, y: 0.38 }, { t: 'spark', x: 0.24, y: 0.55 }, { t: 'spark', x: 0.72, y: 0.70 },
  ], parts: [{ poly: '70% 27%, 82% 27%, 82% 38%, 76% 41%, 67% 41%, 67% 34%', origin: '79% 29%', anim: 'wag' }] },
  frame_cat: { cx: 0.478, cy: 0.497, r: 0.26, fx: [
    { t: 'glow', x: 0.15, y: 0.49, s: 0.12 }, { t: 'glow', x: 0.17, y: 0.69, s: 0.09 }, { t: 'glow', x: 0.78, y: 0.50, s: 0.06 },
    { t: 'book', x: 0.46, y: 0.80 },
    { t: 'spark', x: 0.22, y: 0.16 }, { t: 'spark', x: 0.90, y: 0.62 }, { t: 'spark', x: 0.08, y: 0.60 }, { t: 'spark', x: 0.66, y: 0.84 },
  ] },
  frame_fox: { cx: 0.499, cy: 0.548, r: 0.285, fx: [
    { t: 'glow', x: 0.15, y: 0.36, s: 0.10 }, { t: 'glow', x: 0.17, y: 0.73, s: 0.09 },
    { t: 'book', x: 0.45, y: 0.85 }, { t: 'zzz', x: 0.40, y: 0.12 },
    { t: 'spark', x: 0.54, y: 0.30 }, { t: 'spark', x: 0.93, y: 0.52 }, { t: 'spark', x: 0.07, y: 0.62 }, { t: 'spark', x: 0.70, y: 0.88 },
  ], sway: true },
  // Clair de Lune : etoiles qui scintillent, lune qui luit, reflet argente.
  frame_moon: { cx: 0.491, cy: 0.509, r: 0.405, shine: true, fx: [{ t: 'glow', x: 0.24, y: 0.14, s: 0.2 }, { t: 'spark', x: 0.327, y: 0.094 }, { t: 'spark', x: 0.822, y: 0.185 }, { t: 'spark', x: 0.056, y: 0.515 }, { t: 'spark', x: 0.942, y: 0.56 }, { t: 'spark', x: 0.478, y: 0.925 }], parts: [
    { poly: '29% 5%, 36.5% 5%, 36.5% 13.5%, 29% 13.5%', origin: '32.7% 9.4%', anim: 'twinkle', overlay: true },
    { poly: '78.5% 14.5%, 86% 14.5%, 86% 22.5%, 78.5% 22.5%', origin: '82.2% 18.5%', anim: 'twinkle', overlay: true },
    { poly: '2% 47.5%, 9% 47.5%, 9% 55.5%, 2% 55.5%', origin: '5.6% 51.5%', anim: 'twinkle', overlay: true },
    { poly: '91% 52.5%, 97.5% 52.5%, 97.5% 59.5%, 91% 59.5%', origin: '94.2% 56%', anim: 'twinkle', overlay: true },
    { poly: '44% 88%, 51.5% 88%, 51.5% 96.5%, 44% 96.5%', origin: '47.8% 92.5%', anim: 'twinkle', overlay: true },
  ] },
  // Pages volantes : les feuilles flottent au vent, paillettes du livre ouvert.
  frame_pages: { cx: 0.477, cy: 0.53, r: 0.37, fx: [{ t: 'book', x: 0.5, y: 0.13 }, { t: 'spark', x: 0.3, y: 0.05 }, { t: 'spark', x: 0.7, y: 0.04 }], parts: [
    { poly: '76% 11%, 86.5% 11%, 86.5% 25%, 76% 25%', origin: '81% 18%', anim: 'flutter' },
    { poly: '82.5% 23%, 96.5% 23%, 96.5% 34%, 82.5% 34%', origin: '89% 28%', anim: 'flutter' },
    { poly: '83% 38%, 96.5% 38%, 96.5% 48.5%, 83% 48.5%', origin: '90% 43%', anim: 'flutter' },
  ] },
  // Bougie : flamme qui vacille, halo qui respire, reflet sur le laiton.
  frame_candle: { cx: 0.49, cy: 0.51, r: 0.403, shine: true, fx: [{ t: 'glow', x: 0.497, y: 0.77, s: 0.26 }], parts: [
    { poly: '46.5% 74%, 52.5% 74%, 52.5% 82.5%, 46.5% 82.5%', origin: '49.6% 82%', anim: 'flicker', overlay: true },
  ] },
  // Herbier : feuille et brin fleuri qui bougent au vent, petales qui tombent.
  frame_herb: { cx: 0.492, cy: 0.512, r: 0.382, fx: [{ t: 'petal', x: 0.2, y: 0.72 }], parts: [
    { poly: '75.5% 15%, 88% 15%, 88% 25%, 75.5% 25%', origin: '76.5% 24%', anim: 'leaf' },
    { poly: '3% 56%, 38% 56%, 38% 91%, 3% 91%', origin: '21% 89%', anim: 'sprig' },
  ] },
  // Cle du Marchand (offert) : la lanterne se balance, sa flamme violette
  // respire, la cle luit, un reflet dore parcourt l'anneau.
  frame_merchant: { cx: 0.482, cy: 0.494, r: 0.385, shine: true, fx: [
    { t: 'glow', x: 0.19, y: 0.37, s: 0.14 }, { t: 'spark', x: 0.12, y: 0.41 }, { t: 'spark', x: 0.24, y: 0.21 }, { t: 'spark', x: 0.86, y: 0.6 }, { t: 'spark', x: 0.12, y: 0.47 }, { t: 'spark', x: 0.83, y: 0.62 },
  ], parts: [
    { poly: '11% 10%, 27% 10%, 27% 49%, 11% 49%', origin: '19% 11%', anim: 'lantern' },
    { poly: '66% 65%, 93% 65%, 93% 94%, 66% 94%', origin: '80% 80%', anim: 'glint', overlay: true },
  ] },
  // ===== Collection d'or =====
  // Animations completes (8 packs de 2026-12) : le decor entier bouge, sans calques.
  frame_fenrir: { cx: 0.5, cy: 0.542, r: 0.2772, fx: [] },
  frame_mamiwata: { cx: 0.458, cy: 0.5168, r: 0.252, fx: [] },
  frame_anansi: { cx: 0.4748, cy: 0.5, r: 0.2688, fx: [] },
  frame_baleine: { cx: 0.5, cy: 0.5504, r: 0.2772, fx: [] },
  frame_chouette: { cx: 0.4328, cy: 0.5336, r: 0.2856, fx: [] },
  frame_griot: { cx: 0.5168, cy: 0.4832, r: 0.2772, fx: [] },
  frame_machine: { cx: 0.5, cy: 0.4832, r: 0.2772, fx: [] },
  frame_courrier: { cx: 0.5168, cy: 0.5, r: 0.2688, fx: [] },
  // Premiere aube (pack des testeurs beta).
  frame_dawn: { cx: 0.5071, cy: 0.5214, r: 0.2857, fx: [] },
  // Grimoire royal : runes et gemmes qui s'allument, lettres qui s'envolent.
  frame_grimoire: { cx: 0.497, cy: 0.461, r: 0.287, fx: [
    { t: 'spark', x: 0.49, y: 0.165 }, { t: 'spark', x: 0.155, y: 0.465 }, { t: 'spark', x: 0.845, y: 0.465 },
    { t: 'glow', x: 0.155, y: 0.465, s: 0.08 }, { t: 'glow', x: 0.845, y: 0.465, s: 0.08 }, { t: 'glow', x: 0.5, y: 0.05, s: 0.16 }, { t: 'book', x: 0.55, y: 0.03 },
  ], parts: [
    { poly: '34% 0%, 67% 0%, 67% 16.5%, 34% 16.5%', origin: '50% 16%', anim: 'float' },
    { poly: '40% 70%, 58% 70%, 58% 96%, 40% 96%', origin: '49% 71%', anim: 'pendulum' },
  ] },
  // Phenix de Plume : ailes qui battent, braises qui montent, lueur de feu.
  frame_phoenix: { cx: 0.484, cy: 0.541, r: 0.314, fx: [
    { t: 'glow', x: 0.5, y: 0.13, s: 0.2 }, { t: 'book', x: 0.5, y: 0.1 }, { t: 'book', x: 0.15, y: 0.3 }, { t: 'book', x: 0.85, y: 0.3 },
    { t: 'spark', x: 0.36, y: 0.12 }, { t: 'spark', x: 0.66, y: 0.1 }, { t: 'spark', x: 0.5, y: 0.93 },
  ], parts: [
    { poly: '0% 0%, 38% 0%, 38% 27%, 20% 33%, 0% 30%', origin: '40% 22%', anim: 'wingL' },
    { poly: '62% 0%, 100% 0%, 100% 30%, 80% 33%, 62% 27%', origin: '60% 22%', anim: 'wingR' },
    { poly: '39% 1%, 61% 1%, 61% 25%, 39% 25%', origin: '50% 25%', anim: 'bob' },
  ] },
  // Bibliotheque celeste : planetes et etoiles qui pulsent, lueur du livre.
  frame_celestial: { cx: 0.491, cy: 0.507, r: 0.319, fx: [
    { t: 'orbit', x: 0.491, y: 0.507, s: 0.93 },
    { t: 'glow', x: 0.5, y: 0.1, s: 0.14 }, { t: 'glow', x: 0.19, y: 0.16, s: 0.07 }, { t: 'glow', x: 0.8, y: 0.18, s: 0.07 }, { t: 'glow', x: 0.93, y: 0.63, s: 0.07 },
    { t: 'spark', x: 0.5, y: 0.02 }, { t: 'spark', x: 0.67, y: 0.19 }, { t: 'spark', x: 0.16, y: 0.34 }, { t: 'spark', x: 0.84, y: 0.36 }, { t: 'spark', x: 0.66, y: 0.84 }, { t: 'spark', x: 0.27, y: 0.69 },
  ] },
  // Rosace de verre : la lumiere traverse le vitrail en couleurs.
  frame_rosace: { cx: 0.497, cy: 0.499, r: 0.329, shine: 'glass', fx: [
    { t: 'spark', x: 0.5, y: 0.08 }, { t: 'spark', x: 0.5, y: 0.92 }, { t: 'spark', x: 0.12, y: 0.5 }, { t: 'spark', x: 0.88, y: 0.5 },
  ] },
  // Couronne des Auteurs : diamants qui etincellent, reflet royal.
  frame_crown: { cx: 0.499, cy: 0.476, r: 0.318, shine: true, fx: [
    { t: 'spark', x: 0.155, y: 0.27 }, { t: 'spark', x: 0.1, y: 0.47 }, { t: 'spark', x: 0.135, y: 0.64 }, { t: 'spark', x: 0.845, y: 0.27 }, { t: 'spark', x: 0.9, y: 0.47 }, { t: 'spark', x: 0.865, y: 0.64 },
    { t: 'spark', x: 0.5, y: 0.04 }, { t: 'glow', x: 0.5, y: 0.1, s: 0.12 }, { t: 'spark', x: 0.5, y: 0.89 },
  ], parts: [
    { poly: '33% 0%, 67% 0%, 67% 17.5%, 33% 17.5%', origin: '50% 17%', anim: 'tilt' },
  ] },
  // Rouages : les engrenages tournent, les aiguilles battent, reflet sur l'anneau.
  frame_kitsune: { cx: 0.4752, cy: 0.4892, r: 0.287, fx: [], sprites: [
    { src: 'frame_kitsune/tailA', box: [51.834, -2.791, 23.525, 17.943], anim: 'swing', pivot: [22.03, 93.33], dur: 3.0, delay: 0.0, amp: 6.5 },
    { src: 'frame_kitsune/tailB', box: [66.986, -3.19, 14.354, 20.335], anim: 'swing', pivot: [33.33, 96.08], dur: 3.0, delay: -0.32, amp: 6.5 },
    { src: 'frame_kitsune/tailC', box: [75.359, 0.399, 16.746, 22.329], anim: 'swing', pivot: [14.29, 92.86], dur: 3.0, delay: -0.64, amp: 6.5 },
    { src: 'frame_kitsune/tailD', box: [82.935, 12.36, 17.703, 22.329], anim: 'swing', pivot: [-2.25, 67.86], dur: 3.0, delay: -0.96, amp: 6.5 },
    { src: 'frame_kitsune/tailE', box: [86.124, 31.499, 16.348, 27.911], anim: 'swing', pivot: [7.32, 24.29], dur: 3.0, delay: -1.28, amp: 5 },
    { src: 'frame_kitsune/tailF', box: [75.359, 45.853, 19.936, 27.911], anim: 'swing', pivot: [46.0, 11.43], dur: 3.0, delay: -1.6, amp: 5 },
    { src: 'frame_kitsune/head', box: [17.225, 0.957, 26.954, 23.764], anim: 'peek', pivot: [86.39, 72.48], dur: 8.0, delay: -2.0, amp: 9.5 },
    { src: 'frame_kitsune/ribbonL', box: [20.574, 68.581, 18.102, 32.057], anim: 'swing', pivot: [31.72, 12.44], dur: 3.4, delay: 0, amp: 6 },
    { src: 'frame_kitsune/tasselL', box: [7.974, 51.356, 10.526, 18.82], anim: 'swing', pivot: [50.0, 18.64], dur: 2.6, delay: -0.8, amp: 7 },
    { src: 'frame_kitsune/tasselR', box: [66.348, 70.973, 10.207, 16.906], anim: 'swing', pivot: [50.78, 21.23], dur: 2.8, delay: -1.7, amp: 7 },
    { src: 'frame_kitsune/fire0', box: [39.314, -1.435, 11.164, 11.164], anim: 'twinkle', pivot: [50.0, 70.71], dur: 1.7, delay: 0.0, amp: 9 },
    { src: 'frame_kitsune/fire1', box: [12.6, 9.091, 13.078, 13.078], anim: 'twinkle', pivot: [50.0, 71.34], dur: 2.0, delay: -0.55, amp: 9 },
    { src: 'frame_kitsune/fire2', box: [67.065, 27.99, 11.802, 11.802], anim: 'twinkle', pivot: [50.0, 70.95], dur: 2.3, delay: -1.1, amp: 9 },
    { src: 'frame_kitsune/fire3', box: [14.354, 56.619, 13.078, 13.078], anim: 'twinkle', pivot: [50.0, 71.34], dur: 1.7, delay: -1.65, amp: 9 },
    { src: 'frame_kitsune/fire4', box: [74.641, 55.104, 11.802, 11.802], anim: 'twinkle', pivot: [50.0, 70.95], dur: 2.0, delay: -2.2, amp: 9 },
    { src: 'frame_kitsune/wisp00', box: [45.534, 46.651, 3.987, 4.466], anim: 'circle', dur: 10.0, delay: 0.32, amp: 910.0 },
    { src: 'frame_kitsune/wisp01', box: [44.976, 46.013, 5.104, 5.742], anim: 'circle', dur: 10.0, delay: 0.16, amp: 710.9 },
    { src: 'frame_kitsune/wisp02', box: [44.338, 45.295, 6.38, 7.177], anim: 'circle', dur: 10.0, delay: 0.0, amp: 568.8 },
    { src: 'frame_kitsune/wisp10', box: [45.534, 46.651, 3.987, 4.466], anim: 'circle', dur: 10.0, delay: -3.01, amp: 910.0 },
    { src: 'frame_kitsune/wisp11', box: [44.976, 46.013, 5.104, 5.742], anim: 'circle', dur: 10.0, delay: -3.17, amp: 710.9 },
    { src: 'frame_kitsune/wisp12', box: [44.338, 45.295, 6.38, 7.177], anim: 'circle', dur: 10.0, delay: -3.33, amp: 568.8 },
    { src: 'frame_kitsune/wisp20', box: [45.534, 46.651, 3.987, 4.466], anim: 'circle', dur: 10.0, delay: -6.35, amp: 910.0 },
    { src: 'frame_kitsune/wisp21', box: [44.976, 46.013, 5.104, 5.742], anim: 'circle', dur: 10.0, delay: -6.51, amp: 710.9 },
    { src: 'frame_kitsune/wisp22', box: [44.338, 45.295, 6.38, 7.177], anim: 'circle', dur: 10.0, delay: -6.67, amp: 568.8 },
    { src: 'frame_kitsune/petal0', box: [45.375, 47.129, 4.306, 3.589], anim: 'whirl', dur: 13, delay: 0, amp: 814.8 },
    { src: 'frame_kitsune/petal1', box: [45.853, 47.528, 3.349, 2.791], anim: 'whirl', dur: 15, delay: -5, amp: 940.5 },
    { src: 'frame_kitsune/petal2', box: [45.694, 47.368, 3.589, 3.03], anim: 'whirl', dur: 17, delay: -9, amp: 1033.3 },
    { src: 'frame_kitsune/petal3', box: [45.136, 46.89, 4.785, 3.987], anim: 'whirl', dur: 14, delay: -11.5, amp: 700.0 },
  ] },
  frame_griffon: { cx: 0.4960, cy: 0.5720, r: 0.2886, fx: [], sprites: [
    { src: 'frame_griffon/cloudR', box: [44.019, 51.994, 55.981, 48.006], anim: 'drift', mask: true, dur: 10, delay: -4, amp: 1.6 },
    { src: 'frame_griffon/cloudL', box: [0.877, 54.386, 44.657, 40.351], anim: 'drift', mask: true, dur: 9, delay: 0, amp: 1.6 },
    { src: 'frame_griffon/wingL', box: [-4.785, -4.785, 55.423, 73.604], anim: 'flap', pivot: [85.76, 29.69], dur: 2.8, delay: 0, amp: 11 },
    { src: 'frame_griffon/wingR', box: [49.601, -4.785, 55.183, 75.279], anim: 'flap', pivot: [13.87, 29.03], dur: 2.8, delay: 0, amp: -11 },
    { src: 'frame_griffon/top', box: [0.0, 0.0, 100.0, 100.0], anim: 'none' },
    { src: 'frame_griffon/ring', box: [0.0, 0.0, 100.0, 100.0], anim: 'orbit', mask: true, dur: 6, shine: 'gold' },
    { src: 'frame_griffon/flash0', box: [44.737, 22.727, 9.569, 9.569], anim: 'flash', dur: 6.0, delay: -5.6 },
    { src: 'frame_griffon/flash1', box: [76.396, 49.92, 9.569, 9.569], anim: 'flash', dur: 6.0, delay: -4.18 },
    { src: 'frame_griffon/flash2', box: [44.817, 80.223, 9.569, 9.569], anim: 'flash', dur: 6.0, delay: -2.6 },
    { src: 'frame_griffon/flash3', box: [12.679, 49.92, 9.569, 9.569], anim: 'flash', dur: 6.0, delay: -1.03 },
    { src: 'frame_griffon/plume0', box: [8.453, 20.415, 7.018, 7.018], anim: 'fall', dur: 5.5, delay: 0, amp: 1400 },
    { src: 'frame_griffon/plume1', box: [84.211, 20.415, 7.018, 7.018], anim: 'fall', dur: 6, delay: -2, amp: 1500 },
    { src: 'frame_griffon/plume2', box: [22.807, 9.25, 7.018, 7.018], anim: 'fall', dur: 6.5, delay: -3.6, amp: 1300 },
    { src: 'frame_griffon/plume3', box: [70.654, 8.453, 7.018, 7.018], anim: 'fall', dur: 5.8, delay: -1.2, amp: 1300 },
    { src: 'frame_griffon/plume4', box: [2.073, 33.971, 7.018, 7.018], anim: 'fall', dur: 5.2, delay: -4.4, amp: 1100 },
    { src: 'frame_griffon/plume5', box: [91.388, 33.971, 7.018, 7.018], anim: 'fall', dur: 6.2, delay: -2.8, amp: 1100 },
  ] },
  frame_rouages: { cx: 0.4873, cy: 0.4812, r: 0.33, fx: [], sprites: [
    { src: "frame_rouages/spring", box: [23.126, 8.134, 12.041, 12.041], anim: "swing", pivot: [49.67, 49.67], mask: true, dur: 2.4, amp: 7 },
    { src: "frame_rouages/g1", box: [2.313, 18.501, 29.027, 29.027], anim: "spin", pivot: [49.97, 49.97], mask: true, dur: 36 },
    { src: "frame_rouages/g3", box: [68.022, 58.612, 22.727, 22.727], anim: "spinRev", pivot: [49.82, 49.82], mask: true, dur: 30 },
    { src: "frame_rouages/g7", box: [46.73, -1.914, 34.609, 34.609], anim: "spin", pivot: [49.82, 49.91], mask: true, dur: 44 },
    { src: "frame_rouages/ring", box: [8.852, 8.214, 79.745, 79.745], anim: "orbit", mask: true, dur: 7, shine: "gold" },
    { src: "frame_rouages/handL", box: [27.033, 73.365, 23.206, 15.55], anim: "tick", pivot: [93.13, 89.74], dur: 4, delay: 0, amp: -5 },
    { src: "frame_rouages/handR", box: [47.049, 72.807, 20.335, 16.108], anim: "tick", pivot: [7.84, 90.1], dur: 4, delay: -1.5, amp: 4 },
    { src: "frame_rouages/pivot", box: [47.368, 86.045, 2.632, 2.632], anim: "none" },
  ] },
  // Givre : les grands flocons tournent et scintillent, reflet sur la glace, la neige tombe des glacons.
  frame_givre: { cx: 0.4848, cy: 0.4847, r: 0.345, fx: [], sprites: [
    { src: 'frame_givre/flakeT', box: [40.829, -0.478, 18.501, 18.501], anim: 'spin', pivot: [50.0, 50.0], dur: 22, delay: 0 },
    { src: 'frame_givre/flakeB', box: [39.793, 76.316, 20.415, 20.415], anim: 'spinRev', pivot: [50.0, 50.0], dur: 26, delay: -9 },
    { src: 'frame_givre/ice', box: [0.0, 0.0, 100.0, 100.0], anim: 'sweep', mask: true, dur: 5.5, shine: 'ice' },
    { src: 'frame_givre/spark0', box: [47.209, 5.901, 5.742, 5.742], anim: 'sparkle', dur: 2.6, delay: 0 },
    { src: 'frame_givre/spark1', box: [47.129, 83.652, 5.742, 5.742], anim: 'sparkle', dur: 2.6, delay: -1.1 },
    { src: 'frame_givre/spark2', box: [88.038, 45.455, 5.742, 5.742], anim: 'sparkle', dur: 2.6, delay: -0.6 },
    { src: 'frame_givre/spark3', box: [4.466, 36.204, 5.742, 5.742], anim: 'sparkle', dur: 2.6, delay: -1.8 },
    { src: 'frame_givre/spark4', box: [89.314, 31.818, 5.742, 5.742], anim: 'sparkle', dur: 2.6, delay: -2.4 },
    { src: 'frame_givre/spark5', box: [35.167, 2.233, 5.742, 5.742], anim: 'sparkle', dur: 2.6, delay: -0.3 },
    { src: 'frame_givre/spark6', box: [64.912, 18.022, 5.742, 5.742], anim: 'sparkle', dur: 2.6, delay: -1.5 },
    { src: 'frame_givre/fall0', box: [26.555, 24.163, 3.19, 3.19], anim: 'fall', dur: 3.4, delay: 0.0, amp: 500 },
    { src: 'frame_givre/fall1', box: [33.732, 19.617, 3.19, 3.19], anim: 'fall', dur: 3.9, delay: -0.9, amp: 520 },
    { src: 'frame_givre/fall2', box: [58.931, 20.415, 3.19, 3.19], anim: 'fall', dur: 4.4, delay: -1.8, amp: 540 },
    { src: 'frame_givre/fall3', box: [73.923, 39.793, 3.19, 3.19], anim: 'fall', dur: 3.4, delay: -2.7, amp: 520 },
    { src: 'frame_givre/fall4', box: [77.352, 62.52, 3.19, 3.19], anim: 'fall', dur: 3.9, delay: -3.6, amp: 420 },
    { src: 'frame_givre/fall5', box: [28.389, 88.676, 3.19, 3.19], anim: 'fall', dur: 4.4, delay: -4.5, amp: 300 },
    { src: 'frame_givre/fall6', box: [69.537, 88.676, 3.19, 3.19], anim: 'fall', dur: 3.4, delay: -5.4, amp: 300 },
    { src: 'frame_givre/fall7', box: [14.753, 55.343, 3.19, 3.19], anim: 'fall', dur: 3.9, delay: -6.3, amp: 380 },
  ] },
  // Automne : les feuilles bruissent, quelques-unes s'envolent en bas a droite, lumiere doree sur la couronne.
  frame_automne: { cx: 0.4689, cy: 0.4609, r: 0.35, fx: [], sprites: [
    { src: 'frame_automne/lfA', box: [3.349, 0.0, 33.732, 38.198], anim: 'swing', pivot: [57.6, 62.54], mask: true, dur: 3.6, delay: 0, amp: 2.5 },
    { src: 'frame_automne/lfB', box: [65.072, 2.791, 27.592, 22.648], anim: 'swing', pivot: [25.92, 41.64], mask: true, dur: 3.2, delay: -1.1, amp: 2.2 },
    { src: 'frame_automne/lfC', box: [-0.718, 30.622, 16.906, 17.384], anim: 'swing', pivot: [79.83, 36.05], mask: true, dur: 2.8, delay: -0.6, amp: 4 },
    { src: 'frame_automne/lfD', box: [74.482, 40.909, 17.624, 15.072], anim: 'swing', pivot: [84.9, 73.59], mask: true, dur: 3.0, delay: -1.9, amp: 3.2 },
    { src: 'frame_automne/lfE', box: [88.915, 38.118, 12.121, 17.863], anim: 'swing', pivot: [29.11, 60.3], mask: true, dur: 2.6, delay: -0.3, amp: 4.5 },
    { src: 'frame_automne/lfF', box: [7.018, 67.065, 22.329, 17.624], anim: 'swing', pivot: [84.02, 54.48], mask: true, dur: 3.4, delay: -2.4, amp: 2.6 },
    { src: 'frame_automne/fly0', box: [81.419, 74.083, 17.305, 16.029], anim: 'fly', dur: 6, delay: 0, amp: 60 },
    { src: 'frame_automne/fly1', box: [76.156, 65.391, 10.367, 9.649], anim: 'fly', dur: 6, delay: -2.2, amp: 110 },
    { src: 'frame_automne/fly2', box: [85.805, 56.619, 8.612, 7.974], anim: 'fly', dur: 6, delay: -4.1, amp: 110 },
    { src: 'frame_automne/gold', box: [0.0, 0.0, 100.0, 100.0], anim: 'orbit', mask: true, dur: 6, shine: 'gold' },
  ] },
  // Abysses : meduse qui pulse, filaments qui ondulent, bulles qui montent,
  // perle qui scintille, reflet qui file le long du ruban d'eau.
  frame_abysses: { cx: 0.5029, cy: 0.4752, r: 0.335, fx: [], sprites: [
    { src: "frame_abysses/bell", box: [68.182, 9.888, 25.12, 19.697], anim: "pulse", pivot: [49.7, 20.31], mask: true, dur: 2.6, delay: 0, amp: 5 },
    { src: "frame_abysses/tentL", box: [73.046, 25.439, 14.274, 17.464], anim: "swing", pivot: [53.39, 9.58], mask: true, dur: 3.2, delay: -0.4, amp: 4 },
    { src: "frame_abysses/tentR", box: [91.467, 26.156, 9.011, 27.033], anim: "swing", pivot: [23.17, 8.05], mask: true, dur: 3.6, delay: -1.6, amp: 4 },
    { src: "frame_abysses/water", box: [0.0, 0.0, 100.0, 100.0], anim: "orbit", mask: true, dur: 7, shine: "aqua" },
    { src: "frame_abysses/spark0", box: [22.568, 76.954, 6.38, 6.38], anim: "sparkle", dur: 2.4, delay: 0 },
    { src: "frame_abysses/spark1", box: [23.445, 79.187, 6.38, 6.38], anim: "sparkle", dur: 2.4, delay: -1.3 },
    { src: "frame_abysses/spark2", box: [36.204, 86.124, 4.785, 4.785], anim: "sparkle", dur: 2.4, delay: -0.7 },
    { src: "frame_abysses/spark3", box: [59.809, 79.984, 4.785, 4.785], anim: "sparkle", dur: 2.4, delay: -2 },
    { src: "frame_abysses/spark4", box: [25.917, 14.434, 4.785, 4.785], anim: "sparkle", dur: 2.4, delay: -1.0 },
    { src: "frame_abysses/bub0", box: [11.164, 70.016, 2.073, 2.073], anim: "fall", dur: 4.0, delay: 0, amp: -900 },
    { src: "frame_abysses/bub1", box: [5.263, 60.845, 2.711, 2.711], anim: "fall", dur: 4.8, delay: -1.2, amp: -700 },
    { src: "frame_abysses/bub2", box: [17.145, 40.51, 3.349, 3.349], anim: "fall", dur: 5.6, delay: -2.4, amp: -600 },
    { src: "frame_abysses/bub3", box: [90.032, 61.164, 2.073, 2.073], anim: "fall", dur: 4.0, delay: -0.6, amp: -800 },
    { src: "frame_abysses/bub4", box: [64.195, 8.612, 2.711, 2.711], anim: "fall", dur: 4.8, delay: -3.1, amp: -500 },
    { src: "frame_abysses/bub5", box: [48.325, 2.711, 3.349, 3.349], anim: "fall", dur: 5.6, delay: -1.8, amp: -300 },
    { src: "frame_abysses/bub6", box: [14.514, 32.297, 2.073, 2.073], anim: "fall", dur: 4.0, delay: -3.7, amp: -650 },
    { src: "frame_abysses/bub7", box: [85.247, 76.396, 2.711, 2.711], anim: "fall", dur: 4.8, delay: -2.9, amp: -700 },
  ] },
  // Encre & Plume : anneau a l'encre au trait fin, plume qui se balance sur sa
  // pointe, gouttes d'encre qui perlent, reflet dore sur les rubans.
  frame_ink: { cx: 0.495, cy: 0.508, r: 0.40, fx: [], shine: true, parts: [
    { poly: '96% 1%, 97% 10%, 81% 26%, 77% 34%, 74.5% 33%, 75.5% 26%, 79% 18%, 87% 6%', origin: '76% 33%', anim: 'quill' },
    { poly: '9% 78.5%, 20% 78.5%, 20% 95.5%, 9% 95.5%', origin: '14% 80%', anim: 'drip' },
  ] },
};

/** Masque qui retire du dessin de base la zone animee (evite le double). */
function partHoleMask(polys: string[]): React.CSSProperties {
  const shapes = polys.map((poly) => `<polygon points='${poly.split(',').map((p) => p.trim().replace(/%/g, '').split(/\s+/).join(',')).join(' ')}'/>`).join('');
  const svg = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'>${shapes}</svg>`)}")`;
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
        if (f.t === 'orbit') return (
          <span key={i} className="plume-dfx-orbit" style={{ ...pos, width: `${(f.s || 0.9) * 100}%`, height: `${(f.s || 0.9) * 100}%`, animationDelay: '0s' }}>
            <i /><b />
          </span>
        );
        if (f.t === 'petal') return (
          <span key={i} className="plume-dfx-petals" style={pos}>
            {[0, 1, 2].map((k) => <i key={k} style={{ animationDelay: `${-k * 2.1}s`, left: `${k * 6 - 6}px` }} />)}
          </span>
        );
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
/**
 * Facon Discord : le decor ne depasse que d'environ 30 % le rond de profil,
 * et la photo grandit jusque sous l'anneau dore (elle remplit le cercle).
 */
const IMAGE_FRAME_FOOTPRINT = 1.3;
/** Epaisseur de l'anneau (fraction de l'image) sous laquelle la photo se glisse. */
const RING_BAND = 0.03;

/** Facteur a appliquer a la photo quand ce cadre est porte (1 = taille normale). */
export function framePhotoScale(frame: string | null | undefined): number {
  const img = frame ? IMAGE_FRAMES[frame] : null;
  return img ? frameFootprint(img) * 2 * (img.r + RING_BAND) : 1;
}

/**
 * Taille du decor par rapport au rond de profil : 1,3 au plus, moins quand le
 * dessin est deja serre autour du trou (la photo garde alors sa taille).
 */
function frameFootprint(img: ImageFrame): number {
  return Math.min(IMAGE_FRAME_FOOTPRINT, 1 / (2 * (img.r + RING_BAND)));
}

export function AvatarFrame({ frame }: { frame: string | null | undefined }) {
  const img = frame ? IMAGE_FRAMES[frame] : null;
  if (img && frame) {
    // Taille et position calculees pour que le TROU de l'illustration tombe
    // exactement sur le rond de la photo.
    const size = frameFootprint(img) * 100;
    const src = cosmeticSrc(`/cosmetics/frames/${frame}.webp`);
    return (
      <span
        aria-hidden="true"
        className={`plume-image-frame pointer-events-none absolute z-10${img.sway ? ' plume-dpart-slide' : ''}`}
        style={{ width: `${size}%`, height: `${size}%`, left: `${50 - img.cx * size}%`, top: `${50 - img.cy * size}%`, transformOrigin: `${img.cx * 100}% ${img.cy * 100}%` }}
      >
        <img
          src={src} alt="" draggable={false}
          className="plume-avatar-frame absolute inset-0 w-full h-full"
          style={img.parts?.some((p) => !p.overlay) ? partHoleMask(img.parts.filter((p) => !p.overlay).map((p) => p.poly)) : undefined}
        />
        {img.parts?.map((part, i) => (
          <img
            key={part.poly} src={src} alt="" draggable={false}
            className={`plume-avatar-frame plume-dpart-${part.anim} absolute inset-0 w-full h-full`}
            style={{ clipPath: `polygon(${part.poly})`, transformOrigin: part.origin, animationDelay: `${-i * 0.9}s` }}
          />
        ))}
        {img.sprites && <SceneSprites dir="/cosmetics/frames" sprites={img.sprites} />}
        {img.shine && (
          <div
            className={`plume-dshine${img.shine === 'glass' ? ' plume-dshine-glass' : ''} absolute inset-0`}
            style={{ WebkitMaskImage: `url(${src})`, maskImage: `url(${src})` } as React.CSSProperties}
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



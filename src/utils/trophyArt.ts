/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * ILLUSTRATIONS des trophees (lecteur et auteur) : un petit dessin SVG par
 * trophee, pose au centre de sa medaille. Contenu statique (viewBox 64x64).
 */

const V = '#7C3AED'; // violet PLUME
const VD = '#5626A8';
const VL = '#B9A2F1';
const G = '#E8B23A'; // or
const P = '#FFF9EA'; // papier
const PL = '#E5D6B5';
const R = '#E11D48';
const INK = '#2A1D40';

export const TROPHY_ART: Record<string, string> = {
  // ── LECTEUR ──
  firstPage: `<path d="M10 44 Q22 38 32 42 Q42 38 54 44 V20 Q42 14 32 18 Q22 14 10 20Z" fill="${P}" stroke="${PL}" stroke-width="2"/><path d="M32 18 V42" stroke="${PL}" stroke-width="2"/><path d="M32 18 Q40 8 50 12 L50 34 Q40 30 32 40Z" fill="#fff" stroke="${VL}" stroke-width="2"/><g stroke="${VL}" stroke-width="2"><path d="M15 25 H27M15 30 H27M15 35 H25"/></g><path d="M45 6 l1.5 4 4 1.5 -4 1.5 -1.5 4 -1.5 -4 -4 -1.5 4 -1.5z" fill="${G}"/>`,
  pageEater: `<rect x="12" y="44" width="40" height="9" rx="2" fill="${V}"/><rect x="15" y="35" width="36" height="9" rx="2" fill="${G}"/><rect x="11" y="26" width="40" height="9" rx="2" fill="#38BDF8"/><rect x="14" y="13" width="36" height="13" rx="2" fill="${R}"/><g fill="#FFFDF7"><circle cx="50" cy="15" r="5"/><circle cx="50" cy="23" r="4"/></g><g fill="${R}"><circle cx="56" cy="10" r="1.6"/><circle cx="58" cy="17" r="1.3"/></g>`,
  theEnd: `<rect x="14" y="10" width="34" height="44" rx="3" fill="${V}"/><rect x="18" y="10" width="30" height="44" rx="2" fill="${VD}"/><path d="M40 10 V30 l4 -4 4 4 V10Z" fill="${G}"/><text x="31" y="40" text-anchor="middle" font-size="9" font-weight="800" font-family="Georgia,serif" fill="${P}">FIN</text>`,
  genreExplorer: `<circle cx="32" cy="32" r="20" fill="${P}" stroke="${VD}" stroke-width="3"/><path d="M32 14 L37 32 L32 50 L27 32Z" fill="${R}"/><path d="M32 32 L37 32 L32 50Z" fill="${VL}"/><circle cx="32" cy="32" r="3" fill="${INK}"/><g fill="${VD}" font-size="6" font-weight="800" text-anchor="middle"><text x="32" y="11">N</text></g>`,
  critic: `<path d="M8 14 H50 Q54 14 54 18 V38 Q54 42 50 42 H24 L14 50 V42 H12 Q8 42 8 38Z" fill="#fff" stroke="${V}" stroke-width="3"/><g stroke="${VL}" stroke-width="3" stroke-linecap="round"><path d="M16 24 H40M16 32 H32"/></g><path d="M42 40 L58 8" stroke="${INK}" stroke-width="2.5"/><path d="M50 22 Q56 8 60 4 Q60 16 52 26Z" fill="${G}"/>`,
  starSower: `<path d="M16 34 Q12 54 28 56 Q44 54 40 34Z" fill="#C8A26B"/><path d="M16 34 Q28 28 40 34" fill="none" stroke="#8A5A2B" stroke-width="3"/><path d="M22 32 Q28 26 34 32" fill="none" stroke="#8A5A2B" stroke-width="2"/><g fill="${G}"><path d="M36 22 l1.8 4.5 4.5 1.8 -4.5 1.8 -1.8 4.5 -1.8 -4.5 -4.5 -1.8 4.5 -1.8z"/><path d="M46 12 l2.2 5.5 5.5 2.2 -5.5 2.2 -2.2 5.5 -2.2 -5.5 -5.5 -2.2 5.5 -2.2z"/><path d="M54 30 l1.4 3.5 3.5 1.4 -3.5 1.4 -1.4 3.5 -1.4 -3.5 -3.5 -1.4 3.5 -1.4z"/></g><path d="M30 30 Q40 16 52 14" fill="none" stroke="${G}" stroke-width="1.5" stroke-dasharray="2 3"/>`,
  collector: `<rect x="10" y="28" width="44" height="24" rx="3" fill="#B45309"/><path d="M10 28 Q32 8 54 28Z" fill="#D97706"/><rect x="10" y="26" width="44" height="5" fill="${G}"/><rect x="28" y="30" width="8" height="10" rx="2" fill="${G}"/><path d="M32 18 C28 13 22 17 32 24 C42 17 36 13 32 18Z" fill="${R}"/>`,
  loyalReader: `<path d="M32 52 C10 38 8 22 20 16 C26 13 30 16 32 20 C34 16 38 13 44 16 C56 22 54 38 32 52Z" fill="${R}"/><path d="M26 40 L44 14" stroke="#fff" stroke-width="2.5"/><path d="M36 26 Q42 12 48 8 Q47 20 39 29Z" fill="#fff"/>`,
  regular: `<rect x="10" y="14" width="44" height="40" rx="5" fill="#fff" stroke="${V}" stroke-width="3"/><rect x="10" y="14" width="44" height="10" rx="5" fill="${V}"/><g stroke="${VL}" stroke-width="3" stroke-linecap="round" fill="none"><path d="M17 33 l3 3 5 -6"/><path d="M29 33 l3 3 5 -6"/><path d="M41 33 l3 3 5 -6"/><path d="M17 45 l3 3 5 -6"/></g><circle cx="44" cy="46" r="3" fill="${G}"/>`,
  // ── AUTEUR ──
  published: `<rect x="14" y="12" width="30" height="40" rx="3" fill="${V}"/><rect x="18" y="16" width="22" height="14" rx="2" fill="${VL}"/><g stroke="${P}" stroke-width="2"><path d="M18 36 H38M18 42 H32"/></g><path d="M30 54 L56 14" stroke="${INK}" stroke-width="2.5"/><path d="M46 30 Q54 12 60 6 Q60 20 50 34Z" fill="#fff" stroke="${VL}" stroke-width="1.5"/>`,
  endlessInk: `<path d="M18 52 Q14 32 22 28 H42 Q50 32 46 52Z" fill="${INK}"/><rect x="24" y="20" width="16" height="8" rx="2" fill="${VD}"/><path d="M42 30 Q56 30 54 42 Q52 52 58 56" fill="none" stroke="${V}" stroke-width="5" stroke-linecap="round"/><circle cx="58" cy="57" r="3" fill="${V}"/><ellipse cx="32" cy="28" rx="9" ry="2.5" fill="${V}"/>`,
  worldBuilder: `<circle cx="32" cy="34" r="20" fill="#38BDF8"/><path d="M16 30 Q22 24 28 30 T40 34 Q46 30 50 36 Q46 46 36 50 Q22 50 16 40Z" fill="#22C55E"/><path d="M26 20 V10 l4 -3 4 3 V20Z" fill="${G}"/><path d="M26 10 l4 -5 4 5" fill="${R}"/><rect x="29" y="14" width="2" height="4" fill="${INK}"/>`,
  coverArt: `<rect x="12" y="8" width="40" height="48" rx="4" fill="${VD}"/><rect x="16" y="12" width="32" height="30" rx="2" fill="#FDE68A"/><path d="M16 42 L26 28 L32 36 L38 26 L48 42Z" fill="${V}"/><circle cx="42" cy="18" r="4" fill="#fff"/><rect x="20" y="47" width="24" height="3" rx="1.5" fill="${G}"/>`,
  hook: `<path d="M40 8 V36 Q40 50 28 50 Q16 50 16 38 L22 42" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><circle cx="40" cy="8" r="4" fill="${G}"/><text x="30" y="40" text-anchor="middle" font-size="16" font-weight="800" font-family="Georgia,serif" fill="${V}">A</text>`,
  juggler: `<path d="M12 44 Q32 4 52 44" fill="none" stroke="${VL}" stroke-width="2" stroke-dasharray="3 4"/><rect x="8" y="40" width="12" height="16" rx="2" fill="${V}"/><rect x="26" y="8" width="12" height="16" rx="2" fill="${G}" transform="rotate(-15 32 16)"/><rect x="44" y="40" width="12" height="16" rx="2" fill="${R}"/>`,
  readAgain: `<path d="M6 32 Q32 8 58 32 Q32 56 6 32Z" fill="#fff" stroke="${V}" stroke-width="3"/><circle cx="32" cy="32" r="10" fill="${V}"/><circle cx="32" cy="32" r="4" fill="${INK}"/><circle cx="36" cy="28" r="2.5" fill="#fff"/>`,
  heartsWon: `<path d="M24 50 C6 38 6 22 16 18 C22 16 24 20 24 22 C24 20 26 16 32 18 C42 22 42 38 24 50Z" fill="${R}"/><path d="M42 40 C30 32 30 20 37 17 C41 16 42 18 42 20 C42 18 44 16 48 17 C55 20 55 32 42 40Z" fill="#F472B6"/>`,
  innerCircle: `<circle cx="32" cy="34" r="20" fill="none" stroke="${VL}" stroke-width="3" stroke-dasharray="4 4"/><g fill="${V}"><circle cx="32" cy="16" r="5"/><path d="M24 29 Q32 21 40 29Z"/></g><g fill="${G}"><circle cx="18" cy="38" r="5"/><path d="M10 50 Q18 42 26 50Z"/></g><g fill="${R}"><circle cx="46" cy="38" r="5"/><path d="M38 50 Q46 42 54 50Z"/></g>`,
  debates: `<path d="M6 10 H36 Q40 10 40 14 V28 Q40 32 36 32 H18 L10 38 V32 Q6 32 6 28Z" fill="${V}"/><path d="M58 26 H28 Q24 26 24 30 V44 Q24 48 28 48 H46 L54 54 V48 Q58 48 58 44Z" fill="${G}"/><g fill="#fff"><circle cx="16" cy="21" r="2"/><circle cx="23" cy="21" r="2"/><circle cx="30" cy="21" r="2"/></g><g fill="${INK}"><circle cx="34" cy="37" r="2"/><circle cx="41" cy="37" r="2"/><circle cx="48" cy="37" r="2"/></g>`,
  carryingVoice: `<path d="M10 26 H20 L40 12 V52 L20 38 H10Z" fill="${V}"/><rect x="14" y="38" width="6" height="12" rx="2" fill="${VD}"/><g fill="none" stroke="${G}" stroke-width="3" stroke-linecap="round"><path d="M46 24 Q52 32 46 40"/><path d="M52 18 Q62 32 52 46"/></g>`,
  ritual: `<path d="M20 10 H44 V16 Q44 26 34 32 Q44 38 44 48 V54 H20 V48 Q20 38 30 32 Q20 26 20 16Z" fill="#fff" stroke="${VD}" stroke-width="3"/><path d="M24 50 Q32 40 40 50Z" fill="${G}"/><path d="M26 18 H38 Q36 24 32 27 Q28 24 26 18Z" fill="${G}"/><rect x="16" y="6" width="32" height="5" rx="2" fill="${V}"/><rect x="16" y="53" width="32" height="5" rx="2" fill="${V}"/>`,
  streak: `<path d="M32 6 C44 18 50 28 46 40 C44 50 38 56 32 56 C24 56 16 50 16 40 C16 30 24 26 26 16 C30 22 30 26 32 28 C34 20 34 12 32 6Z" fill="#F97316"/><path d="M32 30 C38 36 40 42 38 48 C36 52 34 54 32 54 C28 54 25 50 25 46 C25 40 30 38 32 30Z" fill="#FDE68A"/>`,
  dawn: `<rect x="4" y="40" width="56" height="16" fill="${VL}"/><circle cx="32" cy="40" r="14" fill="${G}"/><rect x="4" y="40" width="56" height="16" fill="#7A3B6E"/><g stroke="${G}" stroke-width="3" stroke-linecap="round"><path d="M32 18 V12M16 26 l-4 -4M48 26 l4 -4M10 38 H6M54 38 H58"/></g><path d="M4 46 Q32 38 60 46" fill="none" stroke="#fff" stroke-width="1.5" opacity=".6"/>`,
  midnight: `<circle cx="32" cy="32" r="22" fill="#2A1659"/><circle cx="28" cy="32" r="13" fill="#FFF4C9"/><circle cx="34" cy="27" r="12" fill="#2A1659"/><g fill="#fff"><path d="M46 16 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2z"/><circle cx="44" cy="42" r="1.5"/><circle cx="20" cy="16" r="1.2"/></g>`,
};

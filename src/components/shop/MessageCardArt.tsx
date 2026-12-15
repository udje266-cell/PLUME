/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * CARTES DE MESSAGE (boutique) : decor pose derriere le nom d'un membre, tel
 * que les AUTRES le voient (liste des discussions ; pas dans la conversation elle-meme).
 * Facon « plaque de nom » : une teinte legere sur toute la ligne et une
 * illustration animee sur la droite, qui s'efface vers la gauche pour laisser
 * le nom lisible. Illustrations dans public/cosmetics/cards, effets ci-dessous.
 */

import type { CSSProperties } from 'react';
import { useCosmetics } from '../../utils/legendFlair';
import { SceneSprites, type SceneSprite } from './SceneSprites';
import { cosmeticSrc } from '../../utils/cosmeticAsset';

/** Point en % de l'illustration (format 3:1). */
type Pt = [number, number];

interface Particles {
  /** twinkle : etoile qui scintille ; rise : braise ou poussiere qui monte ;
   *  fall : goutte qui tombe ; leaf / paper / petal : chute en flottant ;
   *  snow : flocon qui descend en dansant ; bubble : bulle qui remonte. */
  kind: 'twinkle' | 'rise' | 'fall' | 'leaf' | 'paper' | 'petal' | 'snow' | 'bubble';
  n: number;
  /** Zone de depart : x0, x1, y0, y1 (en %). */
  area: [number, number, number, number];
  color: string;
  /** Taille en px (min, max). */
  size: [number, number];
  /** Duree d'un cycle en secondes. */
  dur: number;
}

interface CardFx {
  /** Centre du lent zoom (le sujet de l'illustration). */
  origin: Pt;
  /** Halo lumineux qui respire (bougie, lune, livre...). */
  glow?: { at: Pt; size: number; color: string; flicker?: boolean };
  particles?: Particles[];
  /** Reflet dore qui traverse la carte. */
  shine?: boolean;
  /** Rayon de lumiere du vitrail. */
  beam?: boolean;
  /** Etoile filante. */
  streak?: Pt;
  /** Objet detoure qui bouge par-dessus l'illustration (cle du Marchand) :
   *  image, boite [x, y, largeur, hauteur] en %, point de pivot dans la boite. */
  sprite?: { src: string; box: [number, number, number, number]; pivot: Pt };
  /** Eclat synchronise avec l'objet : lumiere de la porte et de la serrure. */
  burst?: { door: Pt; lock: Pt };
  /** Morceaux decoupes et animes (public/cosmetics/cards/<src>.webp). */
  sprites?: SceneSprite[];
}

/** Effets de chaque carte, places sur le sujet de son illustration. */
export const MESSAGE_CARD_FX: Record<string, CardFx> = {
  card_ink: {
    origin: [85, 60],
    glow: { at: [85, 72], size: 22, color: 'rgba(167,139,250,.55)' },
    particles: [
      { kind: 'fall', n: 4, area: [75, 79, 55, 62], color: '#6D28D9', size: [3, 5], dur: 3.4 },
      { kind: 'twinkle', n: 5, area: [62, 98, 8, 92], color: '#F5D27A', size: [2, 3], dur: 2.6 },
    ],
  },
  card_moon: {
    origin: [92, 40],
    glow: { at: [92, 38], size: 30, color: 'rgba(253,230,138,.45)' },
    particles: [{ kind: 'twinkle', n: 9, area: [60, 99, 4, 75], color: '#FFFFFF', size: [2, 4], dur: 2.4 }],
    streak: [86, 6],
  },
  card_pages: {
    origin: [82, 50],
    particles: [
      { kind: 'paper', n: 5, area: [70, 98, 10, 70], color: '#FFF8EA', size: [7, 11], dur: 7 },
      { kind: 'petal', n: 4, area: [72, 99, 5, 60], color: '#C4B5FD', size: [5, 7], dur: 6 },
    ],
  },
  card_candle: {
    origin: [84, 35],
    glow: { at: [83.5, 22], size: 34, color: 'rgba(253,186,116,.6)', flicker: true },
    particles: [{ kind: 'rise', n: 7, area: [76, 92, 25, 60], color: '#FDE68A', size: [2, 3], dur: 3.2 }],
  },
  card_herb: {
    origin: [82, 50],
    particles: [
      { kind: 'leaf', n: 6, area: [55, 98, 0, 35], color: '#5B8C3A', size: [7, 10], dur: 7.5 },
      { kind: 'twinkle', n: 5, area: [60, 98, 20, 90], color: '#FFF3B0', size: [2, 3], dur: 3 },
    ],
  },
  card_grimoire: {
    origin: [80, 55],
    glow: { at: [80, 58], size: 30, color: 'rgba(253,224,138,.55)' },
    particles: [{ kind: 'rise', n: 9, area: [72, 90, 40, 65], color: '#FCD34D', size: [2, 3], dur: 3.6 }],
    shine: true,
  },
  card_phoenix: {
    origin: [82, 35],
    glow: { at: [82, 38], size: 38, color: 'rgba(251,146,60,.45)', flicker: true },
    particles: [{ kind: 'rise', n: 12, area: [50, 99, 55, 100], color: '#FDBA74', size: [2, 4], dur: 3 }],
  },
  card_celestial: {
    origin: [88, 45],
    glow: { at: [90, 62], size: 24, color: 'rgba(196,181,253,.5)' },
    particles: [{ kind: 'twinkle', n: 11, area: [62, 99, 5, 90], color: '#E0E7FF', size: [2, 4], dur: 2.2 }],
    shine: true,
  },
  card_rosace: {
    origin: [78, 32],
    glow: { at: [78, 30], size: 30, color: 'rgba(196,181,253,.45)' },
    particles: [{ kind: 'rise', n: 8, area: [45, 75, 45, 95], color: '#F5E1FF', size: [2, 3], dur: 6 }],
    beam: true,
  },
  card_crown: {
    origin: [83, 45],
    glow: { at: [83, 42], size: 30, color: 'rgba(253,224,138,.5)' },
    particles: [{ kind: 'twinkle', n: 9, area: [70, 97, 10, 70], color: '#FFF1C2', size: [2, 4], dur: 2.4 }],
    shine: true,
  },
  // Cle du Marchand : la cle arrive en flottant, entre dans la serrure, tourne,
  // la porte s'illumine et la cle se fond dans la lumiere (boucle de 7 s).
  card_merchant: {
    origin: [84, 48],
    glow: { at: [62, 26], size: 13, color: 'rgba(192,132,252,.75)', flicker: true },
    particles: [
      { kind: 'rise', n: 8, area: [78, 92, 35, 80], color: '#FCD34D', size: [2, 3], dur: 3.4 },
      { kind: 'twinkle', n: 6, area: [66, 98, 5, 70], color: '#FFF1C2', size: [2, 3], dur: 2.6 },
    ],
    sprite: { src: 'card_merchant_key', box: [45.53, 37.02, 41.3, 50.55], pivot: [99.3, 23] },
    burst: { door: [84.5, 47], lock: [87.1, 47.5] },
  },
  card_rouages: {
    origin: [86, 50],
    glow: { at: [54.4, 78.3], size: 16, color: 'rgba(255,183,94,.55)', flicker: true },
    particles: [{ kind: 'twinkle', n: 6, area: [52, 99, 15, 85], color: '#FFD58A', size: [2, 3], dur: 2.8 }],
    sprites: [
      { src: "card_rouages/gjewel", box: [74.448, 16.575, 10.313, 30.939], anim: "spin", pivot: [50.0, 50.0], mask: true, dur: 24 },
      { src: "card_rouages/gbig", box: [57.182, 48.895, 15.378, 46.133], anim: "spinRev", pivot: [50.0, 50.0], mask: true, dur: 40 },
      { src: "card_rouages/hsec", box: [79.926, 27.762, 14.18, 42.541], anim: "seconds", pivot: [50.0, 50.0], dur: 60 },
      { src: "card_rouages/hub", box: [86.28, 46.823, 1.473, 4.42], anim: "none" },
      { src: "card_rouages/glass", box: [78.867, 25.691, 16.575, 48.619], anim: "sweep", mask: true, dur: 6.5, shine: "white" },
    ],
  },
  card_givre: {
    origin: [93, 34],
    glow: { at: [93, 34], size: 22, color: 'rgba(224,242,255,.5)' },
    particles: [
      { kind: 'snow', n: 12, area: [56, 99, 0, 75], color: '#FFFFFF', size: [2, 4], dur: 5.5 },
      { kind: 'snow', n: 4, area: [20, 56, 0, 60], color: '#F0F9FF', size: [2, 3], dur: 6.5 },
    ],
    sprites: [
      { src: 'card_givre/flake', box: [84.162, 7.459, 17.495, 52.486], anim: 'swing', pivot: [50.0, 50.0], mask: true, dur: 7, amp: 10 },
      { src: 'card_givre/spark0', box: [90.838, 27.486, 4.144, 12.431], anim: 'sparkle', dur: 2.8, delay: 0 },
      { src: 'card_givre/spark1', box: [86.326, 12.431, 2.762, 8.287], anim: 'sparkle', dur: 2.8, delay: -0.9 },
      { src: 'card_givre/spark2', box: [95.764, 46.961, 2.762, 8.287], anim: 'sparkle', dur: 2.8, delay: -1.7 },
      { src: 'card_givre/spark3', box: [54.972, 5.801, 2.762, 8.287], anim: 'sparkle', dur: 2.8, delay: -0.5 },
      { src: 'card_givre/spark4', box: [37.063, 86.188, 2.578, 7.735], anim: 'sparkle', dur: 2.8, delay: -1.3 },
      { src: 'card_givre/spark5', box: [16.16, 1.519, 2.302, 6.906], anim: 'sparkle', dur: 2.8, delay: -2.1 },
      { src: 'card_givre/spark6', box: [74.448, 38.26, 2.118, 6.354], anim: 'sparkle', dur: 2.8, delay: -0.7 },
    ],
  },
  card_automne: {
    origin: [84, 40],
    glow: { at: [70, 18], size: 30, color: 'rgba(255,214,150,.45)' },
    particles: [
      { kind: 'leaf', n: 5, area: [58, 97, 8, 55], color: '#D9481F', size: [7, 10], dur: 7 },
      { kind: 'leaf', n: 3, area: [62, 95, 5, 45], color: '#EE9A2E', size: [6, 9], dur: 8 },
    ],
    sprites: [
      { src: 'card_automne/branch', box: [51.243, -4.144, 50.138, 92.68], anim: 'swing', pivot: [97.25, 13.1], mask: true, dur: 6, delay: 0, amp: 1.4 },
      { src: 'card_automne/shadeT', box: [36.602, -4.144, 18.094, 34.254], anim: 'drift', mask: true, dur: 7, delay: 0, amp: 2.5 },
      { src: 'card_automne/shadeB', box: [35.912, 53.729, 32.136, 36.326], anim: 'drift', mask: true, dur: 8, delay: -3, amp: 2 },
    ],
  },
  // Abysses : les algues ondulent, les rayons de lumiere respirent, un reflet
  // file sur la surface, des bulles montent.
  card_fenrir: { origin: [82, 45] },
  card_mamiwata: { origin: [82, 50] },
  card_anansi: { origin: [80, 45] },
  card_baleine: { origin: [84, 45] },
  card_chouette: { origin: [82, 40] },
  card_griot: { origin: [85, 50] },
  card_machine: { origin: [82, 45] },
  card_courrier: { origin: [80, 45] },
  card_dawn: { origin: [84, 45] },
  card_kitsune: {
    origin: [80, 50],
    glow: { at: [76, 24], size: 22, color: 'rgba(110,180,255,.45)' },
    particles: [
      { kind: 'petal', n: 6, area: [62, 98, 0, 60], color: '#F5D0FE', size: [5, 8], dur: 7 },
    ],
    sprites: [
    { src: 'card_kitsune/tails', box: [59.853, -4.144, 41.529, 108.287], anim: 'swing', pivot: [75.39, 93.11], mask: true, dur: 4.6, delay: 0, amp: 1.6 },
    { src: 'card_kitsune/fire0', box: [71.593, 10.359, 8.287, 24.862], anim: 'twinkle', dur: 1.9, delay: 0, amp: 14 },
    { src: 'card_kitsune/fire1', box: [64.227, 63.536, 8.748, 26.243], anim: 'twinkle', dur: 2.4, delay: -1.1, amp: 14 },
    ],
  },
  card_griffon: {
    origin: [80, 55],
    glow: { at: [78, 45], size: 30, color: 'rgba(255,220,140,.4)' },
    particles: [
      { kind: 'twinkle', n: 6, area: [60, 98, 5, 70], color: '#FDE68A', size: [3, 5], dur: 4 },
    ],
    sprites: [
    { src: 'card_griffon/clouds', box: [50.645, 71.823, 50.737, 28.177], anim: 'drift', dur: 8, delay: 0, amp: 1.0 },
    { src: 'card_griffon/body', box: [65.378, 20.718, 29.466, 70.442], anim: 'pulse', pivot: [48.44, 90.2], mask: true, dur: 4.2, delay: 0, amp: 1.6 },
    { src: 'card_griffon/wing', box: [75.967, 0.0, 24.954, 77.348], anim: 'swing', pivot: [27.68, 58.93], mask: true, dur: 4.2, delay: -1.05, amp: 1.2 },
    ],
  },
  card_abysses: {
    origin: [76, 55],
    glow: { at: [48, 6], size: 30, color: 'rgba(150,240,235,.4)' },
    particles: [
      { kind: 'bubble', n: 8, area: [62, 98, 20, 95], color: '#CFFAFE', size: [3, 6], dur: 5 },
      { kind: 'bubble', n: 4, area: [2, 22, 30, 95], color: '#CFFAFE', size: [2, 5], dur: 6 },
    ],
    sprites: [
      { src: 'card_abysses/weedTL', box: [-1.381, -4.144, 11.51, 45.718], anim: 'swing', pivot: [20.69, 91.09], mask: true, dur: 5.5, delay: 0, amp: 2.2 },
      { src: 'card_abysses/weedBL', box: [-1.381, 58.84, 14.733, 45.304], anim: 'swing', pivot: [33.13, 90.96], mask: true, dur: 6, delay: -2, amp: 2.5 },
      { src: 'card_abysses/kelpR', box: [75.599, -4.144, 19.245, 45.718], anim: 'swing', pivot: [64.44, 146.86], mask: true, dur: 6.5, delay: -1, amp: 1.3 },
      { src: 'card_abysses/weedM', box: [50.599, 63.26, 12.247, 36.878], anim: 'swing', pivot: [52.27, 92.85], mask: true, dur: 5, delay: -1.5, amp: 3 },
      { src: 'card_abysses/leafC', box: [60.589, 31.768, 14.273, 62.293], anim: 'swing', pivot: [76.45, 93.48], mask: true, dur: 6, delay: -3, amp: 2 },
      { src: 'card_abysses/rays', box: [16.483, 0.0, 63.49, 59.945], anim: 'glow', dur: 4.5, delay: 0 },
      { src: 'card_abysses/surf', box: [0.0, 0.0, 100.0, 28.453], anim: 'sweep', mask: true, dur: 5, shine: 'aqua' },
      { src: 'card_abysses/bub0', box: [71.961, 88.398, 1.059, 3.177], anim: 'fall', dur: 4.5, delay: 0, amp: -900 },
      { src: 'card_abysses/bub1', box: [65.746, 75.691, 1.473, 4.42], anim: 'fall', dur: 5.3, delay: -1.4, amp: -800 },
      { src: 'card_abysses/bub2', box: [77.072, 64.641, 1.888, 5.663], anim: 'fall', dur: 6.1, delay: -2.6, amp: -700 },
      { src: 'card_abysses/bub3', box: [7.459, 82.459, 1.059, 3.177], anim: 'fall', dur: 4.5, delay: -0.8, amp: -750 },
      { src: 'card_abysses/bub4', box: [3.729, 54.696, 1.473, 4.42], anim: 'fall', dur: 5.3, delay: -3.2, amp: -600 },
      { src: 'card_abysses/bub5', box: [61.05, 93.232, 1.888, 5.663], anim: 'fall', dur: 6.1, delay: -2, amp: -950 },
    ],
  },
};

/** Les cartes connues (un id inconnu n'affiche rien). */
export function isMessageCard(id: string | null | undefined): id is string {
  return !!id && id in MESSAGE_CARD_FX;
}

/** Hasard stable : memes positions a chaque rendu. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function hash(text: string) {
  let h = 7;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) % 100000;
  return h;
}

function ParticleSet({ p, seed }: { p: Particles; seed: number }) {
  const rand = seeded(seed);
  const flat = p.kind === 'leaf' || p.kind === 'petal';
  return (
    <>
      {Array.from({ length: p.n }, (_, i) => {
        const [x0, x1, y0, y1] = p.area;
        const size = p.size[0] + rand() * (p.size[1] - p.size[0]);
        const style = {
          left: `${x0 + rand() * (x1 - x0)}%`,
          top: `${y0 + rand() * (y1 - y0)}%`,
          width: size,
          height: p.kind === 'paper' ? size * 1.3 : flat ? size * 0.55 : size,
          color: p.color,
          animationDuration: `${p.dur * (0.8 + rand() * 0.4)}s`,
          animationDelay: `${-rand() * p.dur}s`,
          '--fx-dx': `${(rand() - 0.5) * 14}px`,
          '--fx-rot': `${(rand() - 0.5) * 120}deg`,
        } as CSSProperties;
        return <i key={i} className={`plume-mcard-p plume-mcard-p-${p.kind}`} style={style} />;
      })}
    </>
  );
}

/**
 * Decor d'une carte de message, a placer dans un parent `relative isolate
 * overflow-hidden` : il se met en fond (-z-10) et ne capte aucun toucher.
 */
export function MessageCardBackdrop({ card }: { card: string | null | undefined }) {
  if (!isMessageCard(card)) return null;
  const fx = MESSAGE_CARD_FX[card];
  const seed = hash(card);
  return (
    <span aria-hidden="true" data-message-card={card} className={`plume-mcard plume-mcard-${card.replace('card_', '')} pointer-events-none absolute inset-0 -z-10 overflow-hidden`}>
      <span className="plume-mcard-art absolute inset-y-0 end-0 w-[78%] max-w-[22rem] overflow-hidden">
        <span className="plume-mcard-stage" style={{ '--fx-o': `${fx.origin[0]}% ${fx.origin[1]}%` } as CSSProperties}>
          <span className="plume-mcard-zoom">
            <img src={cosmeticSrc(`/cosmetics/cards/${card}.webp`)} alt="" draggable={false} decoding="async" className="plume-mcard-img" />
            {fx.sprites && <SceneSprites dir="/cosmetics/cards" sprites={fx.sprites} />}
            {fx.beam && <i className="plume-mcard-beam" />}
            {fx.burst && (
              <i className="plume-mcard-door" style={{ left: `${fx.burst.door[0]}%`, top: `${fx.burst.door[1]}%` }} />
            )}
            {fx.glow && (
              <i
                className={`plume-mcard-halo${fx.glow.flicker ? ' is-flicker' : ''}`}
                style={{ left: `${fx.glow.at[0]}%`, top: `${fx.glow.at[1]}%`, width: `${fx.glow.size}%`, background: `radial-gradient(closest-side, ${fx.glow.color}, transparent)` }}
              />
            )}
            {fx.sprite && (
              <img
                src={`/cosmetics/cards/${fx.sprite.src}.webp`}
                alt=""
                draggable={false}
                decoding="async"
                className="plume-mcard-sprite"
                style={{
                  left: `${fx.sprite.box[0]}%`,
                  top: `${fx.sprite.box[1]}%`,
                  width: `${fx.sprite.box[2]}%`,
                  height: `${fx.sprite.box[3]}%`,
                  transformOrigin: `${fx.sprite.pivot[0]}% ${fx.sprite.pivot[1]}%`,
                }}
              />
            )}
            {fx.burst && <i className="plume-mcard-lock" style={{ left: `${fx.burst.lock[0]}%`, top: `${fx.burst.lock[1]}%` }} />}
            {fx.particles?.map((p, i) => <ParticleSet key={i} p={p} seed={seed + i * 101} />)}
            {fx.streak && <i className="plume-mcard-streak" style={{ left: `${fx.streak[0]}%`, top: `${fx.streak[1]}%` }} />}
            {fx.shine && <i className="plume-mcard-shine" />}
          </span>
        </span>
      </span>
    </span>
  );
}

/** Carte de message EQUIPEE par un membre (lue dans le cache des cosmetiques). */
export function UserMessageCard({ userId }: { userId: string | null | undefined }) {
  const { messageCard } = useCosmetics(userId);
  return <MessageCardBackdrop card={messageCard} />;
}

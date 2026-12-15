/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cadre d'un commentaire : BANNIERE animee choisie par son auteur — une scene
 * dessinee et animee qui remplit toute la carte, sous un voile sombre pour
 * garder le texte lisible — ou le style par defaut.
 */

import type React from 'react';
import { commentBannerById, IMAGE_BANNERS, NIGHT_BANNERS, NIGHT_BANNER_BOTTOM, NIGHT_BANNER_SKY, LIGHT_FULL_BANNERS, RICH_BANNER_FX, PAPER_BANNERS, PAPER_BANNER_STYLE } from '../../utils/commentBanners';
import BannerArt from './BannerArt';
import { SceneSprites } from '../shop/SceneSprites';
import type { RichBannerFx as RichBannerFxT } from '../../utils/commentBanners';
import { cosmeticSrc } from '../../utils/cosmeticAsset';

interface Props {
  bannerId?: string | null;
  className: string;
  /** Classes de fond/bordure par defaut (sans banniere). */
  plainClassName: string;
  children: React.ReactNode;
}

export default function CommentBannerFrame({ bannerId, className, plainClassName, children }: Props) {
  const banner = commentBannerById(bannerId);
  if (!banner) return <div className={`${className} ${plainClassName}`}>{children}</div>;
  // Banniere de NUIT : le ciel remplit la carte (ancre en haut), etoiles qui
  // scintillent aux bons endroits et etoile filante de temps en temps.
  if (NIGHT_BANNERS.has(banner.id)) {
    const spacing = (className.match(/(^|\s)space-y-\S+/g) || []).join(' ');
    const outer = className.replace(/(^|\s)space-y-\S+/g, ' ');
    return (
      <div
        className={`${outer} relative overflow-hidden isolate border-[1.5px] border-[#C9CDE8]/25 shadow-[0_4px_18px_rgba(10,8,40,0.45)]`}
        style={{ backgroundColor: NIGHT_BANNER_BOTTOM[banner.id], backgroundImage: NIGHT_BANNER_SKY[banner.id] ? `url(${NIGHT_BANNER_SKY[banner.id]})` : RICH_BANNER_FX[banner.id]?.parts ? 'none' : `url(${cosmeticSrc(`/cosmetics/banners/${banner.id}.webp`)})`, backgroundSize: '100% auto', backgroundRepeat: 'no-repeat', backgroundPosition: 'top center' }}
      >
        <NightSky id={banner.id} />
        <div aria-hidden className="w-full" style={{ paddingTop: banner.id === 'banner_merchant' ? 'calc(18% - 12px)' : RICH_BANNER_FX[banner.id] ? 'calc(15.5% - 12px)' : 'calc(12% - 12px)' }} />
        <div className={`relative ${LIGHT_FULL_BANNERS.has(banner.id) ? 'plume-banner-paper' : 'plume-banner-content'} ${spacing}`}>{children}</div>
      </div>
    );
  }
  // Banniere sur PAPIER : toute la carte est du papier, le bandeau s'ecrit
  // (ou se deroule) en tete, le texte est ecrit a l'encre.
  if (PAPER_BANNERS.has(banner.id)) {
    const spacing = (className.match(/(^|\s)space-y-\S+/g) || []).join(' ');
    const outer = className.replace(/(^|\s)space-y-\S+/g, ' ');
    const st = PAPER_BANNER_STYLE[banner.id];
    return (
      <div
        className={`${outer} relative overflow-hidden isolate border-[1.5px] border-[#B07A12]/35 shadow-[0_4px_18px_rgba(20,16,13,0.18)]`}
        style={{ background: st.paper }}
      >
        <PaperHeader id={banner.id} />
        <div aria-hidden className="w-full" style={{ paddingTop: `calc(${st.ratio * 100}% - 14px)` }} />
        <div className={`relative plume-banner-paper ${spacing}`}>{children}</div>
      </div>
    );
  }
  // Banniere ILLUSTREE (4:1) : bandeau en en-tete, texte dessous sur un fond
  // nuit assorti (l'image n'est jamais deformee).
  if (IMAGE_BANNERS.has(banner.id)) {
    const spacing = (className.match(/(^|\s)space-y-\S+/g) || []).join(' ');
    const outer = className.replace(/(^|\s)space-y-\S+/g, ' ');
    return (
      <div className={`${outer} relative overflow-hidden isolate border-[1.5px] border-[#B07A12]/50 bg-gradient-to-b from-[#24142F] to-[#140C1C] shadow-[0_4px_18px_rgba(20,16,13,0.35)]`}>
        <img src={cosmeticSrc(`/cosmetics/banners/${banner.id}.webp`)} alt="" aria-hidden draggable={false} className="absolute top-0 inset-x-0 w-full aspect-[4/1] object-cover -z-10 plume-banner-img" />
        <span aria-hidden className="plume-banner-sparkles absolute top-0 inset-x-0 aspect-[4/1] -z-10" />
        <div aria-hidden className="w-full" style={{ paddingTop: 'calc(25% - 22px)' }} />
        <div className={`relative plume-banner-content ${spacing}`}>{children}</div>
      </div>
    );
  }
  // L'espacement vertical (space-y-*) s'applique au CONTENU, jamais au fond :
  // sinon le dessin et le voile sont decales et laissent une bande en bas.
  const spacing = (className.match(/(^|\s)space-y-\S+/g) || []).join(' ');
  const outer = className.replace(/(^|\s)space-y-\S+/g, ' ');
  return (
    <div className={`${outer} relative overflow-hidden isolate border-[1.5px] border-white/10 shadow-[0_4px_18px_rgba(20,16,13,0.25)]`}>
      <BannerArt id={banner.id} />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-black/45 via-black/25 to-black/55" />
      <div className={`relative plume-banner-content ${spacing}`}>{children}</div>
    </div>
  );
}

// Etoiles de la banniere « Clair de Lune » (positions en % de l'image 3:1,
// recalculees pour une carte ancree en haut et etiree en largeur).
const NIGHT_STARS: Array<[number, number, number]> = [
  [3.1, 14.7, 0], [15.5, 9.3, 1.1], [29.4, 12.4, 2.3], [46.3, 17.2, 0.6], [70.4, 15.1, 1.7], [80, 9.7, 2.9], [97.4, 10.8, 0.3],
];

/** Scintillements + etoile filante + halo de lune poses sur le ciel. */
export function NightSky({ id }: { id: string }) {
  if (id === 'banner_candle') return <CandleLights />;
  if (RICH_BANNER_FX[id]) return <RichFx id={id} fx={RICH_BANNER_FX[id]} />;
  return (
    <div aria-hidden className="absolute inset-x-0 top-0 aspect-[3/1] -z-10 pointer-events-none">
      {NIGHT_STARS.map(([x, y, d]) => (
        <span key={x} className="plume-night-star" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${-d}s` }} />
      ))}
      <span className="plume-night-moon" style={{ left: '91.5%', top: '14%' }} />
      <span className="plume-night-shoot" />
    </div>
  );
}

/** Bandeau d'une banniere papier : trait qui s'ecrit, avion qui s'envole. */
export function PaperHeader({ id }: { id: string }) {
  const st = PAPER_BANNER_STYLE[id];
  return (
    <div aria-hidden className="absolute top-0 inset-x-0 -z-10 pointer-events-none" style={{ aspectRatio: `${1 / st.ratio}` }}>
      <img src={cosmeticSrc(`/cosmetics/banners/${id}.webp`)} alt="" draggable={false} className="absolute inset-0 w-full h-full plume-banner-img plume-ink-write" />
      {st.petals && [0, 1, 2, 3].map((k) => <span key={k} className="plume-paper-petal" style={{ left: `${36 + k * 7}%`, animationDelay: `${-k * 1.6}s` }} />)}
      {st.plane && <img src={`/cosmetics/banners/${id}_plane.webp`} alt="" draggable={false} className="plume-paper-plane absolute plume-banner-img" />}
    </div>
  );
}

// Flammes de la banniere « Bougie » (positions en % de l'image 3:1).
const CANDLE_FLAMES: Array<[number, number, number]> = [[84.4, 17.5, 0], [88.1, 23.5, 0.7], [90.65, 9.8, 1.3]];

/** Flammes qui vacillent, halo chaud et volute de fumee. */
function CandleLights() {
  return (
    <div aria-hidden className="absolute inset-x-0 top-0 aspect-[3/1] -z-10 pointer-events-none">
      <span className="plume-candle-halo" style={{ left: '88%', top: '22%' }} />
      {CANDLE_FLAMES.map(([x, y, d]) => (
        <span key={x} className="plume-candle-flame" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${-d}s` }} />
      ))}
      <span className="plume-candle-smoke" style={{ left: '82.5%', top: '6%' }} />
    </div>
  );
}

/** Effets des bannieres de la Collection d'or. */
function RichFx({ id, fx }: { id: string; fx: RichBannerFxT }) {
  return (
    <div aria-hidden className="absolute inset-x-0 top-0 aspect-[3/1] -z-10 pointer-events-none overflow-hidden">
      {fx.parts && <img src={cosmeticSrc(`/cosmetics/banners/${id}.webp`)} alt="" draggable={false} className="absolute inset-0 w-full h-full plume-banner-img" style={holeMask(fx.parts.map((p) => p.poly))} />}
      {fx.parts?.map((p, i) => (
        <img key={p.poly} src={cosmeticSrc(`/cosmetics/banners/${id}.webp`)} alt="" draggable={false} className={`absolute inset-0 w-full h-full plume-banner-img plume-rbpart-${p.anim}`} style={{ clipPath: `polygon(${p.poly})`, transformOrigin: p.origin, animationDelay: `${-i * 0.8}s` }} />
      ))}
      {fx.sprites && <SceneSprites dir="/cosmetics/banners" sprites={fx.sprites} />}
      {fx.bird && (
        <span className="plume-rb-flight absolute top-0 inset-x-0" style={{ aspectRatio: '6 / 1' }}>
          <img src={`/cosmetics/banners/${id}_bird.webp`} alt="" draggable={false} className="plume-rb-bird absolute inset-0 w-full h-full plume-banner-img" />
        </span>
      )}
      {fx.shoot && <span className="plume-night-shoot" />}
      {fx.dust && Array.from({ length: 12 }, (_, k) => <span key={`d${k}`} className="plume-rich-dust" style={{ left: `${(k * 8.3 + 3) % 100}%`, top: `${12 + (k * 13) % 34}%`, animationDelay: `${-k * 0.9}s` }} />)}
      {fx.glows?.map(([x, y, s], i) => <span key={`g${i}`} className="plume-rich-glow" style={{ left: `${x}%`, top: `${y}%`, width: `${s}%`, animationDelay: `${-i * 1.3}s` }} />)}
      {fx.rays?.map((x, i) => <span key={`r${i}`} className="plume-rich-ray" style={{ left: `${x}%`, animationDelay: `${-i * 0.9}s` }} />)}
      {fx.sparks?.map(([x, y], i) => <span key={`s${i}`} className="plume-night-star" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${-i * 0.7}s` }} />)}
      {fx.letters && [0, 1, 2, 3, 4].map((k) => <span key={`l${k}`} className="plume-rich-letter" style={{ left: `${fx.letters![0] + (k - 2) * 2.2}%`, top: `${fx.letters![1]}%`, animationDelay: `${-k * 0.8}s` }}>{'Aeqlr'[k]}</span>)}
      {fx.embers && Array.from({ length: 10 }, (_, k) => <span key={`e${k}`} className="plume-rich-ember" style={{ left: `${30 + k * 6.5}%`, top: `${10 + (k % 4) * 6}%`, animationDelay: `${-k * 0.55}s` }} />)}
      {fx.sweep && <span className="plume-rich-sweep" />}
    </div>
  );
}

/** Retire du dessin de base les zones animees (sinon on verrait double). */
function holeMask(polys: string[]): React.CSSProperties {
  const shapes = polys.map((poly) => `<polygon points='${poly.split(',').map((p) => p.trim().replace(/%/g, '').split(/\s+/).join(',')).join(' ')}'/>`).join('');
  const svg = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'>${shapes}</svg>`)}")`;
  return {
    WebkitMaskImage: `${svg}, linear-gradient(#000,#000)`, maskImage: `${svg}, linear-gradient(#000,#000)`,
    WebkitMaskSize: '100% 100%', maskSize: '100% 100%',
    WebkitMaskComposite: 'xor', maskComposite: 'exclude',
  } as React.CSSProperties;
}

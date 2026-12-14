import React from 'react';

/**
 * Morceau d'illustration decoupe a part et anime (engrenage qui tourne,
 * aiguille qui avance, branche qui se balance...). L'image de base a deja
 * ce morceau efface proprement : on ne voit jamais de trou.
 */
export type SpriteAnim =
  | 'spin' | 'spinRev' | 'seconds' | 'tick' | 'swing' | 'sway' | 'pulse' | 'bob' | 'drift'
  | 'orbit' | 'sweep' | 'twinkle' | 'glow' | 'sparkle' | 'fall' | 'fly' | 'swim' | 'none'
  | 'circle' | 'whirl' | 'peek' | 'flap' | 'flash';

export interface SceneSprite {
  /** Chemin sans extension, relatif au dossier du decor (ex. 'frame_rouages/g1'). */
  src: string;
  /** Boite [x, y, largeur, hauteur] en % de l'image. */
  box: [number, number, number, number];
  anim: SpriteAnim;
  /** Pivot en % de la boite. */
  pivot?: [number, number];
  /** Fenetre fixe (<src>_m.webp) : le morceau tourne dedans sans deborder. */
  mask?: boolean;
  /** Duree d'un cycle (s). */
  dur?: number;
  delay?: number;
  /** Amplitude (degres pour les rotations, % pour les translations/zooms). */
  amp?: number;
  /** Teinte d'un reflet (orbit / sweep). */
  shine?: 'gold' | 'ice' | 'white' | 'warm' | 'aqua';
}

function maskStyle(url: string): React.CSSProperties {
  return {
    WebkitMaskImage: `url(${url})`, maskImage: `url(${url})`,
    WebkitMaskSize: '100% 100%', maskSize: '100% 100%',
    WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
  } as React.CSSProperties;
}

/** Calques animes poses sur une illustration (a placer dans un parent `relative`). */
export function SceneSprites({ dir, sprites }: { dir: string; sprites: SceneSprite[] }) {
  return (
    <>
      {sprites.map((s) => {
        const [x, y, w, h] = s.box;
        const url = `${dir}/${s.src}`;
        const vars = {
          '--sx-dur': `${s.dur ?? 4}s`,
          '--sx-delay': `${s.delay ?? 0}s`,
          '--sx-amp': `${s.amp ?? 5}`,
          transformOrigin: s.pivot ? `${s.pivot[0]}% ${s.pivot[1]}%` : '50% 50%',
        } as React.CSSProperties;
        const isShine = s.anim === 'orbit' || s.anim === 'sweep';
        return (
          <span
            key={s.src}
            className="plume-sx"
            style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, ...(s.mask ? maskStyle(`${url}_m.webp`) : null) }}
          >
            {isShine ? (
              <i className={`plume-sx-${s.anim} plume-sx-tint-${s.shine ?? 'gold'}`} style={vars} />
            ) : (
              <img src={`${url}.webp`} alt="" draggable={false} className={`plume-sx-${s.anim}`} style={vars} />
            )}
          </span>
        );
      })}
    </>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Medaille d'un trophee : couleur selon le palier (bronze / argent / or),
 * grisee et cadenassee tant que rien n'est atteint.
 */

import { Trophy as TrophyIcon, Lock } from 'lucide-react';
import type { TrophyTier } from '../../utils/trophies';
import { TROPHY_ART } from '../../utils/trophyArt';

const TIER_STYLE: Record<TrophyTier, string> = {
  bronze: 'bg-gradient-to-br from-[#F1C39B] via-[#C07A45] to-[#8A4E26] text-white shadow-[0_4px_14px_rgba(192,122,69,0.35)]',
  silver: 'bg-gradient-to-br from-[#F4F6F9] via-[#AEB6C2] to-[#7D8796] text-white shadow-[0_4px_14px_rgba(125,135,150,0.35)]',
  gold: 'bg-gradient-to-br from-[#FFE9A8] via-[#E8B23A] to-[#B07A12] text-white shadow-[0_4px_16px_rgba(224,168,46,0.45)]',
};

const SIZE = {
  sm: { box: 'w-8 h-8', icon: 'w-4 h-4' },
  md: { box: 'w-12 h-12', icon: 'w-6 h-6' },
  lg: { box: 'w-20 h-20', icon: 'w-10 h-10' },
};

interface TrophyMedalProps {
  tier: TrophyTier | null;
  size?: keyof typeof SIZE;
  /** Palier vise mais non atteint : couleur estompee. */
  ghost?: boolean;
  /** Palier a montrer en filigrane quand `tier` est null. */
  ghostTier?: TrophyTier;
  /** Cle du trophee : son illustration remplace l'icone generique. */
  art?: string;
}

const PAD = { sm: 'p-[3px]', md: 'p-1', lg: 'p-1.5' };

/** Illustration du trophee dans un disque creme, cerclee par la couleur du palier. */
function ArtMedal({ art, tier, size, dim }: { art: string; tier: TrophyTier | null; size: keyof typeof SIZE; dim: boolean }) {
  const s = SIZE[size];
  const ring = tier ? TIER_STYLE[tier] : 'bg-[#D7C9F7] dark:bg-[#3A2F27]';
  return (
    <span className={`${s.box} relative shrink-0 rounded-full ${PAD[size]} ${ring} ${dim ? 'opacity-50' : ''}`} aria-hidden>
      <span className="block w-full h-full rounded-full bg-[#FFFDF7] dark:bg-[#F5F2FD] overflow-hidden">
        <svg
          viewBox="0 0 64 64"
          className={`w-full h-full ${tier ? '' : 'grayscale opacity-60'}`}
          // Dessin statique defini dans le code (utils/trophyArt).
          dangerouslySetInnerHTML={{ __html: TROPHY_ART[art] }}
        />
      </span>
      {!tier && (
        <span className="absolute -bottom-0.5 -end-0.5 rounded-full bg-[#7C3AED] text-white p-0.5">
          <Lock className="w-2.5 h-2.5" />
        </span>
      )}
    </span>
  );
}

export default function TrophyMedal({ tier, size = 'md', ghost = false, ghostTier, art }: TrophyMedalProps) {
  const s = SIZE[size];
  const shown = tier ?? ghostTier ?? null;
  if (art && TROPHY_ART[art]) return <ArtMedal art={art} tier={shown} size={size} dim={ghost || (!tier && !!ghostTier)} />;
  if (!shown) {
    return (
      <span className={`${s.box} shrink-0 rounded-full flex items-center justify-center bg-[#ECE7F3] dark:bg-[#2A221C] text-[#B9A2F1]`} aria-hidden>
        <Lock className={s.icon} />
      </span>
    );
  }
  const dim = ghost || !tier;
  return (
    <span className={`${s.box} shrink-0 rounded-full flex items-center justify-center ring-2 ring-white/70 dark:ring-black/20 ${TIER_STYLE[shown]} ${dim ? 'opacity-45 saturate-50' : ''}`} aria-hidden>
      <TrophyIcon className={`${s.icon} drop-shadow`} />
    </span>
  );
}

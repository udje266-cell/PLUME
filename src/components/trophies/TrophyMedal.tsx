/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Medaille d'un trophee : couleur selon le palier (bronze / argent / or),
 * grisee et cadenassee tant que rien n'est atteint.
 */

import { Trophy as TrophyIcon, Lock } from 'lucide-react';
import type { TrophyTier } from '../../utils/trophies';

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
}

export default function TrophyMedal({ tier, size = 'md', ghost = false, ghostTier }: TrophyMedalProps) {
  const s = SIZE[size];
  const shown = tier ?? ghostTier ?? null;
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

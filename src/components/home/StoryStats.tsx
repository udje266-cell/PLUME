import { Eye, Heart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '../../i18n/format';
import type { Story } from '../../types';

/** Compteur compact : 1234 → « 1,2 k ». */
export function formatStat(n: number): string {
  return formatNumber(Number(n) || 0, { notation: 'compact', maximumFractionDigits: 1 });
}

type Props = { story: Story; className?: string };

/** Lectures (œil) + j'aime (cœur) d'un récit, chiffres compacts. */
export function StoryStats({ story, className = '' }: Props) {
  const { t } = useTranslation('home');
  const reads = story.reads || 0;
  // Total des « j'aime » : livre + chapitres (meme chiffre que la fiche).
  const likes = (story.likes || 0) + (story.chapterLikes || 0);
  return (
    <span className={`flex items-center gap-2 ${className}`}>
      <span className="flex items-center gap-0.5" aria-label={t('book.reads', { formatted: formatStat(reads) })}>
        <Eye aria-hidden="true" className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#B9A2F1]" /><span aria-hidden="true">{formatStat(reads)}</span>
      </span>
      <span className="flex items-center gap-0.5" aria-label={t('book.likes', { formatted: formatStat(likes) })}>
        <Heart aria-hidden="true" className="h-3.5 w-3.5 fill-[#F5B941] text-[#F5B941]" /><span aria-hidden="true">{formatStat(likes)}</span>
      </span>
    </span>
  );
}

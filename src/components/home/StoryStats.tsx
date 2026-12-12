import { Eye } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '../../i18n/format';
import type { Story } from '../../types';

/** Compteur compact : 1234 → « 1,2 k ». */
export function formatStat(n: number): string {
  return formatNumber(Number(n) || 0, { notation: 'compact', maximumFractionDigits: 1 });
}

type Props = { story: Story; className?: string };

/** Lectures (œil) d'un récit, chiffre compact. Les « j'aime » ne s'affichent
 *  que dans la fiche du livre. */
export function StoryStats({ story, className = '' }: Props) {
  const { t } = useTranslation('home');
  const reads = story.reads || 0;
  return (
    <span className={`flex items-center gap-2 ${className}`}>
      <span className="flex items-center gap-0.5" aria-label={t('book.reads', { formatted: formatStat(reads) })}>
        <Eye aria-hidden="true" className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#B9A2F1]" /><span aria-hidden="true">{formatStat(reads)}</span>
      </span>
    </span>
  );
}

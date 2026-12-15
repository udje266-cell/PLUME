/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Accueil : « Sélection pour toi » en mosaïque qui défile sur le côté.
 * Chaque panneau = une grande couverture (titre, auteur, compteurs) + quatre
 * petites ; la grande change de côté d'un panneau à l'autre. Remplace la
 * longue grille qui empilait tout à la suite.
 */
import type React from 'react';
import { useTranslation } from 'react-i18next';
import type { Story } from '../../types';
import { labelGenre } from '../../i18n/taxonomy';
import { StoryStats } from './StoryStats';
import { latestReleaseTime } from '../../utils/recommendation';

type CoverFn = (story: Story, width?: number) => string;
interface Props {
  books: Story[];
  cover: CoverFn;
  onSelect: (story: Story) => void;
  onCoverError: (title: string) => (e: React.SyntheticEvent<HTMLImageElement>) => void;
}

/** Découpe en panneaux de 5 (1 grande + 4 petites). */
export function mosaicPanels<T>(items: T[], size = 5): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function SelectionMosaic({ books, cover, onSelect, onCoverError }: Props) {
  const { t } = useTranslation('home');
  const panels = mosaicPanels(books);
  const big = (story: Story, place: React.CSSProperties) => (
    <button
      key={story.id}
      style={place}
      onClick={() => onSelect(story)}
      aria-label={t('book.discover', { title: story.title })}
      className="group relative block h-full min-w-0 overflow-hidden rounded-[18px] bg-[#EBE4FB] text-start shadow-[0_6px_18px_rgba(36,26,20,.16)] dark:bg-[#1E1814]"
    >
      <img src={cover(story, 520)} alt="" onError={onCoverError(story.title)} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-[#14100D]/95 via-[#14100D]/60 to-transparent" />
      {(story.genres?.[0] || story.genre) && (
        <span className="absolute start-2.5 top-2.5 max-w-[80%] truncate rounded-full bg-[#7C3AED]/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
          {labelGenre(story.genres?.[0] || story.genre)}
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 block p-3">
        <span className="line-clamp-2 font-serif text-[17px] font-semibold leading-tight text-white sm:text-[19px]">{story.title}</span>
        <span className="mt-0.5 block truncate text-[11px] text-white/75">{story.authorName}</span>
        <StoryStats story={story} className="mt-1 text-[11px] font-semibold text-white [&_svg:first-child]:text-[#C9B5F5]" />
      </span>
    </button>
  );
  const small = (story: Story, place: React.CSSProperties) => (
    <button
      key={story.id}
      style={place}
      onClick={() => onSelect(story)}
      aria-label={t('book.discover', { title: story.title })}
      className="group relative block h-full min-w-0 overflow-hidden rounded-[14px] bg-[#EBE4FB] text-start shadow-[0_3px_10px_rgba(36,26,20,.12)] dark:bg-[#1E1814]"
    >
      <img src={cover(story, 260)} alt="" onError={onCoverError(story.title)} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]" />
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[45%] bg-gradient-to-t from-[#14100D]/85 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 block truncate px-2 pb-1.5 text-[11px] font-semibold text-white">{story.title}</span>
    </button>
  );
  return (
    <div className="-mx-[18px] flex snap-x snap-mandatory gap-3 overflow-x-auto px-[18px] pb-2 scrollbar-none sm:-mx-7 sm:px-7 lg:mx-0 lg:px-0">
      {panels.map((panel, i) => {
        const [first, ...rest] = panel;
        const bigRight = i % 2 === 1;
        // Placement explicite de chaque couverture : sans ça, certains
        // WebView poussaient la grande dans une 4e colonne et laissaient un trou.
        const cols = rest.length > 2 ? 3 : rest.length ? 2 : 1;
        const bigCol = bigRight ? cols : 1;
        const smallCols = cols === 1 ? [] : bigRight ? Array.from({ length: cols - 1 }, (_, c) => c + 1) : Array.from({ length: cols - 1 }, (_, c) => c + 2);
        const smallSlot = (k: number): React.CSSProperties => ({
          gridColumn: smallCols[k % smallCols.length],
          gridRow: Math.floor(k / smallCols.length) + 1,
        });
        return (
          <div
            key={first.id}
            className={`grid h-[290px] shrink-0 snap-start grid-rows-2 gap-2.5 sm:h-[340px] ${rest.length > 2 ? `w-[88%] max-w-[520px] ${bigRight ? 'grid-cols-[1fr_1fr_1.35fr]' : 'grid-cols-[1.35fr_1fr_1fr]'}` : rest.length ? `w-[66%] max-w-[390px] ${bigRight ? 'grid-cols-[1fr_1.35fr]' : 'grid-cols-[1.35fr_1fr]'}` : 'w-[52%] max-w-[260px] grid-cols-1'}`}
          >
            {big(first, { gridColumn: bigCol, gridRow: '1 / span 2' })}
            {rest.map((story, k) => small(story, smallSlot(k)))}
          </div>
        );
      })}
    </div>
  );
}

/** « Tendances » : une rangée qui défile, avec le rang en grand chiffre. */
export function TrendingRow({ books, cover, onSelect, onCoverError }: Props) {
  const { t } = useTranslation('home');
  return (
    <ol className="-mx-[18px] flex snap-x gap-1 overflow-x-auto px-[18px] pb-2 scrollbar-none sm:-mx-7 sm:px-7 lg:mx-0 lg:px-0">
      {books.map((story, i) => (
        <li key={story.id} className="flex shrink-0 snap-start items-end">
          <span aria-hidden="true" className="plume-rank -me-3 font-serif text-[64px] font-black leading-[.8] text-transparent">{i + 1}</span>
          <button onClick={() => onSelect(story)} aria-label={t('book.discover', { title: story.title })} className="group relative w-[104px] text-start">
            <span className="block overflow-hidden rounded-[12px] shadow-[0_4px_12px_rgba(36,26,20,.14)]">
              <img src={cover(story, 220)} alt="" onError={onCoverError(story.title)} loading="lazy" className="aspect-[0.7] w-full bg-[#EBE4FB] object-cover transition group-hover:scale-[1.04] dark:bg-[#14100D]" />
            </span>
            <span className="mt-1.5 block truncate text-[12px] font-medium text-[#241A14] dark:text-[#F1E8DA]">{story.title}</span>
            <StoryStats story={story} className="text-[11px] font-semibold text-[#6B5A48] dark:text-[#B8A992]" />
          </button>
        </li>
      ))}
    </ol>
  );
}

/** « il y a 3 jours », « hier », « aujourd'hui »... dans la langue de l'appli. */
function releaseAgo(at: number, lang: string): string {
  if (!at) return '';
  const days = Math.max(0, Math.round((Date.now() - at) / 86_400_000));
  try {
    const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
    if (days < 31) return rtf.format(-days, 'day');
    if (days < 365) return rtf.format(-Math.round(days / 30), 'month');
    return rtf.format(-Math.round(days / 365), 'year');
  } catch { return ''; }
}

/** Accueil : « Dernières sorties », nouveaux récits et nouveaux chapitres. */
export function NewReleasesRow({ books, cover, onSelect, onCoverError }: Props) {
  const { t, i18n } = useTranslation('home');
  return (
    <ul className="-mx-[18px] flex snap-x gap-3 overflow-x-auto px-[18px] pb-2 scrollbar-none sm:-mx-7 sm:px-7 lg:mx-0 lg:px-0">
      {books.map((story) => {
        const at = latestReleaseTime(story);
        const isNewBook = Math.abs(at - (new Date(story.publishDate).getTime() || 0)) < 86_400_000;
        return (
          <li key={story.id} className="shrink-0 snap-start">
            <button onClick={() => onSelect(story)} aria-label={t('book.discover', { title: story.title })} className="group relative w-[112px] text-start">
              <span className="relative block overflow-hidden rounded-[12px] shadow-[0_4px_12px_rgba(36,26,20,.14)]">
                <img src={cover(story, 220)} alt="" onError={onCoverError(story.title)} loading="lazy" className="aspect-[0.7] w-full bg-[#EBE4FB] object-cover transition group-hover:scale-[1.04] dark:bg-[#14100D]" />
                <span className="absolute start-1.5 top-1.5 rounded-full bg-[#7C3AED] px-2 py-0.5 text-[10px] font-extrabold text-white shadow">{isNewBook ? t('latest.newBook') : t('latest.newChapter')}</span>
              </span>
              <span className="mt-1.5 block truncate text-[12px] font-medium text-[#241A14] dark:text-[#F1E8DA]">{story.title}</span>
              <span className="block truncate text-[11px] text-[#6B5A48] dark:text-[#B8A992]">{releaseAgo(at, i18n.language)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

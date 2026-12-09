/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Tableau des trophees a paliers (bronze / argent / or) : onglets Lecteur /
 * Auteur, bloc « Presque debloques », sections thematiques repliables et
 * fiche de detail. Partage par l'ecran Succes et par le profil.
 */

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, PenTool, ChevronDown, Check, Lock, Sparkles } from 'lucide-react';
import {
  nearestTrophies, tierCount, tierLabel,
  type Trophy, type TrophyCategory, type TrophyTheme,
} from '../../utils/trophies';
import TrophyMedal from './TrophyMedal';

const THEMES_BY_CATEGORY: Record<TrophyCategory, TrophyTheme[]> = {
  reader: ['reading', 'community', 'routine'],
  author: ['writing', 'audience', 'routine'],
};

function ProgressBar({ t }: { t: Trophy }) {
  const pct = Math.round(t.progress * 100);
  return (
    <div className="h-1.5 w-full rounded-full bg-[#ECE7F3] dark:bg-[#14100D] overflow-hidden" aria-hidden>
      <div className="h-full rounded-full bg-[#7C3AED]" style={{ width: `${pct}%` }} />
    </div>
  );
}

function TrophyRow({ t, onOpen }: { t: Trophy; onOpen: () => void }) {
  const { t: tx, i18n } = useTranslation('achievements');
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`w-full flex items-center gap-3 rounded-2xl p-3 text-start transition active:scale-[0.99] ${
        t.tier ? 'bg-white dark:bg-[#1E1814] shadow-[0_1px_8px_rgba(124,58,237,0.07)]' : 'bg-[#F5F2FD]/60 dark:bg-[#1E1814]/50'
      }`}
    >
      <TrophyMedal tier={t.tier} size="md" art={t.key} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className={`line-clamp-2 text-[14px] font-bold ${t.tier ? 'text-[#241A14] dark:text-[#FAF8FD]' : 'text-[#6B5A48] dark:text-[#B8A992]'}`}>{t.title}</span>
          <TierPips t={t} />
        </span>
        <span className="block text-[12px] leading-snug text-[#6B5A48] dark:text-[#B8A992] line-clamp-2">{!t.tier ? t.hint : t.nextTier ? t.goalDesc : t.desc}</span>
        {t.nextTier ? (
          <span className="mt-1.5 flex items-center gap-2">
            <ProgressBar t={t} />
            {t.tier && (
              <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[#6B5A48] dark:text-[#B8A992]">
                {tx('trophies.ui.progress', { value: fmt(Math.min(t.value, t.target)), target: fmt(t.target) })}
              </span>
            )}
          </span>
        ) : (
          <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#6A2FCF] dark:text-[#B9A2F1]">
            <Check className="w-3.5 h-3.5" aria-hidden /> {tx('trophies.ui.completed')}
          </span>
        )}
      </span>
    </button>
  );
}

const PIP_COLOR: Record<string, string> = { bronze: 'bg-[#C07A45]', silver: 'bg-[#9AA4B2]', gold: 'bg-[#E0A82E]' };

function TierPips({ t }: { t: Trophy }) {
  return (
    <span className="flex items-center gap-1 shrink-0" aria-hidden>
      {t.steps.map((s) => (
        <span key={s.tier} className={`w-1.5 h-1.5 rounded-full ${s.reached ? PIP_COLOR[s.tier] : 'bg-[#D7C9F7] dark:bg-[#3A2F27]'}`} />
      ))}
    </span>
  );
}

function TrophyDetail({ t, onClose }: { t: Trophy; onClose: () => void }) {
  const { t: tx, i18n } = useTranslation('achievements');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[2147483000] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={t.title} className="w-full max-w-sm rounded-3xl bg-[#FAF8FD] dark:bg-[#14100D] p-6 text-center" style={{ marginBottom: 'env(safe-area-inset-bottom)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-center"><TrophyMedal tier={t.tier} size="lg" art={t.key} /></div>
        <h3 className="mt-3 font-serif text-2xl font-bold text-[#241A14] dark:text-[#FAF8FD]">{t.title}</h3>
        <p className="mt-1 text-[13px] font-bold text-[#6A2FCF] dark:text-[#B9A2F1]">
          {t.tier ? tierLabel(t.tier) : tx('trophies.ui.locked')}
        </p>
        <p className="mt-2 text-sm text-[#6B5A48] dark:text-[#B8A992]">{t.tier ? t.desc : t.hint}</p>
        <ul className="mt-4 space-y-2 text-start">
          {t.steps.map((s) => (
            <li key={s.tier} className="flex items-center gap-3 rounded-xl bg-white dark:bg-[#1E1814] px-3 py-2">
              <TrophyMedal tier={s.reached ? s.tier : null} size="sm" ghostTier={s.tier} />
              <span className="flex-1 text-[13px] font-semibold text-[#241A14] dark:text-[#FAF8FD]">{tierLabel(s.tier)}</span>
              <span className="text-[12px] tabular-nums text-[#6B5A48] dark:text-[#B8A992]">{t.tier ? s.threshold.toLocaleString(i18n.language) : '???'}</span>
              {s.reached ? <Check className="w-4 h-4 text-[#7C3AED]" aria-hidden /> : <Lock className="w-4 h-4 text-[#B9A2F1]" aria-hidden />}
            </li>
          ))}
        </ul>
        {t.nextTier && (
          <div className="mt-4 space-y-1.5">
            <ProgressBar t={t} />
            <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">
              {tx('trophies.ui.nextTier', { tier: tierLabel(t.nextTier) })}{t.tier ? ` · ${tx('trophies.ui.progress', { value: Math.min(t.value, t.target).toLocaleString(i18n.language), target: t.target.toLocaleString(i18n.language) })}` : ''}
            </p>
          </div>
        )}
        <button type="button" onClick={onClose} className="mt-5 w-full min-h-[44px] rounded-full bg-[#7C3AED] text-white text-sm font-bold">{tx('trophies.ui.close')}</button>
      </div>
    </div>,
    document.body,
  );
}

function ThemeSection({ theme, items, onOpen }: { theme: TrophyTheme; items: Trophy[]; onOpen: (t: Trophy) => void }) {
  const { t: tx } = useTranslation('achievements');
  const { reached, total } = tierCount(items);
  return (
    <details open className="group/theme">
      <summary className="list-none cursor-pointer flex items-center gap-2 min-h-[44px] [&::-webkit-details-marker]:hidden">
        <span className="font-serif text-lg font-bold text-[#241A14] dark:text-[#FAF8FD]">{tx(`trophies.themes.${theme}`)}</span>
        <span className="text-[12px] font-semibold text-[#6B5A48] dark:text-[#B8A992]">{tx('trophies.ui.tiersReached', { reached, total })}</span>
        <ChevronDown className="w-4 h-4 ms-auto text-[#6B5A48] transition-transform group-open/theme:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-2 pt-1">
        {items.map((t) => <TrophyRow key={t.id} t={t} onOpen={() => onOpen(t)} />)}
      </div>
    </details>
  );
}

interface TrophyBoardProps {
  trophies: Trophy[];
  defaultCategory: TrophyCategory;
  /** Onglets visibles (un lecteur ne voit pas forcement l'onglet auteur). */
  categories?: TrophyCategory[];
}

export default function TrophyBoard({ trophies, defaultCategory, categories = ['reader', 'author'] }: TrophyBoardProps) {
  const { t: tx } = useTranslation('achievements');
  const [category, setCategory] = useState<TrophyCategory>(categories.includes(defaultCategory) ? defaultCategory : categories[0]);
  const [open, setOpen] = useState<Trophy | null>(null);

  const list = useMemo(() => trophies.filter((t) => t.category === category), [trophies, category]);
  const { reached, total } = tierCount(list);
  const nearest = useMemo(() => nearestTrophies(list, 3), [list]);

  return (
    <div className="space-y-4">
      {categories.length > 1 && (
        <div className="grid grid-cols-2 gap-1 bg-[#F5F2FD] dark:bg-[#1E1814] p-1 rounded-full" role="tablist">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={category === c}
              onClick={() => setCategory(c)}
              className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-full text-[13px] font-bold transition ${
                category === c ? 'bg-white dark:bg-[#14100D] text-[#6A2FCF] dark:text-[#D7C9F7] shadow-sm' : 'text-[#6B5A48] dark:text-[#B8A992]'
              }`}
            >
              {c === 'reader' ? <BookOpen className="w-4 h-4" aria-hidden /> : <PenTool className="w-4 h-4" aria-hidden />}
              {tx(c === 'reader' ? 'trophies.ui.tabReader' : 'trophies.ui.tabAuthor')}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 text-[12px] font-bold text-[#6B5A48] dark:text-[#B8A992]">
        <Sparkles className="w-4 h-4 text-[#7C3AED]" aria-hidden />
        <span>{tx('trophies.ui.tiersReached', { reached, total })}</span>
        <div className="flex-1 h-1.5 bg-[#ECE7F3] dark:bg-[#14100D] rounded-full overflow-hidden">
          <div className="h-full bg-[#7C3AED]" style={{ width: `${total ? (reached / total) * 100 : 0}%` }} />
        </div>
      </div>

      {nearest.length > 0 ? (
        <section>
          <h2 className="font-serif text-lg font-bold text-[#241A14] dark:text-[#FAF8FD] mb-2">{tx('trophies.ui.nearest')}</h2>
          <div className="grid grid-cols-3 gap-2">
            {nearest.map((t) => (
              <button key={t.id} type="button" onClick={() => setOpen(t)} className="rounded-2xl bg-gradient-to-b from-[#F5F2FD] to-white dark:from-[#1E1814] dark:to-[#14100D] border border-[#EBE4FB] dark:border-[#3A2F27] p-2.5 flex flex-col items-center text-center gap-1.5 active:scale-[0.98] transition">
                <TrophyMedal tier={t.tier} ghostTier={t.nextTier ?? undefined} size="md" art={t.key} />
                <span className="text-[12px] font-bold leading-tight text-[#241A14] dark:text-[#FAF8FD] line-clamp-2">{t.title}</span>
                <ProgressBar t={t} />
                <span className="text-[10px] tabular-nums text-[#6B5A48] dark:text-[#B8A992]">{Math.round(t.progress * 100)} %</span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <p className="text-center text-sm font-semibold text-[#6A2FCF] dark:text-[#B9A2F1]">{tx('trophies.ui.allDone')}</p>
      )}

      {THEMES_BY_CATEGORY[category].map((theme) => {
        const items = list.filter((t) => t.theme === theme);
        return items.length ? <ThemeSection key={theme} theme={theme} items={items} onOpen={setOpen} /> : null;
      })}

      {open && <TrophyDetail t={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

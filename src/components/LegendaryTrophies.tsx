/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Vitrine des TROPHEES LEGENDAIRES & SECRETS.
 *
 * Confidentialite : ce composant n'AFFICHE que ce que le serveur renvoie. Il ne
 * connait AUCUNE condition d'obtention (elles vivent uniquement dans le module
 * serveur src/server/legendary.ts). Un trophee secret verrouille n'est jamais
 * present dans la reponse API — il n'existe donc pas ici : pas d'indice, pas de
 * progression, pas de compteur.
 *
 * Deux modes :
 *   - `owner`  : liste du membre courant (GET /api/me/legendary). Declenche
 *     l'evaluation serveur + persiste les nouveaux deblocages, montre les
 *     legendaires VISIBLES meme verrouilles (condition masquee) et les SECRETS
 *     seulement s'ils sont acquis. Affiche une celebration a chaque nouveau
 *     deblocage.
 *   - `public` : legendes DEBLOQUEES d'un profil (GET /api/users/:id/legendary),
 *     sans rien de verrouille.
 */

import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Crown, Lock, Sparkles } from 'lucide-react';
import type { LegendaryTrophy } from '../types';
import { formatUnlockDate } from '../utils/achievements';
import { authHeaders } from '../utils/auth';

const RARITY_STYLE: Record<LegendaryTrophy['rarity'], string> = {
  legendaire: 'bg-[#EBE4FB] border-[#9B78EA] dark:bg-[#1E1814] dark:border-[#8656E6]',
  divin: 'bg-[#D7C9F7] border-[#6A2FCF] dark:bg-[#1E1814] dark:border-[#B9A2F1]',
};
const BADGE = 'bg-[#F5F2FD] text-[#5626A8] dark:bg-[#5626A8]/30 dark:text-[#D7C9F7]';
function RarityLine({ t, className = '' }: { t: LegendaryTrophy; className?: string }) {
  const { t: tr, i18n } = useTranslation('achievements');
  if (typeof t.holders !== 'number') return null;
  const pct = t.holdersPercent ?? 0;
  const label = t.holders === 0
    ? tr('legend.noHolder')
    : pct < 0.1
      ? tr('legend.heldByTiny')
      : tr('legend.heldBy', { percent: pct.toLocaleString(i18n.language, { maximumFractionDigits: 1 }) });
  return <span className={`text-[11px] font-bold text-[#B07A12] dark:text-[#E8B23A] ${className}`}>{label}</span>;
}

function TrophyCard({ t, onClick }: { t: LegendaryTrophy; onClick: () => void }) {
  const { t: tr } = useTranslation('achievements');
  const locked = t.unlocked === false;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative text-start rounded-2xl border p-3 flex flex-col gap-1.5 active:scale-[0.98] transition ${RARITY_STYLE[t.rarity]} ${locked ? 'opacity-70' : ''}`}
    >
      <div className="flex items-center justify-between">
        <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${BADGE}`}>
          {tr(`legend.rarity.${t.rarity}`)}
        </span>
        {locked ? <Lock className="w-3.5 h-3.5 text-[#9B78EA]" /> : <span className="text-base leading-none">{t.icon}</span>}
      </div>
      <h4 className="text-xs font-bold text-[#241A14] dark:text-[#FAF8FD] leading-tight flex items-center gap-1">
        {t.name}
      </h4>
      <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] leading-snug line-clamp-3">{t.description}</p>
      <RarityLine t={t} className="mt-auto" />
      {!locked && t.unlockedDate && (
        <span className="text-[11px] italic text-[#6B5A48] dark:text-[#B8A992] mt-auto pt-1">{tr('ui.unlockedOn', { date: formatUnlockDate(t.unlockedDate) })}</span>
      )}
    </button>
  );
}

interface Props {
  /** Mode `owner` = membre courant (evaluation) ; `public` = profil consulte. */
  mode: 'owner' | 'public';
  /** Requis en mode `public` : l'utilisateur dont on affiche les legendes. */
  userId?: string;
  /** Grille plus dense (3 colonnes) — utilisé sur le profil. */
  compact?: boolean;
}

export default function LegendaryTrophies({ mode, userId, compact }: Props) {
  const { t: tr } = useTranslation('achievements');
  const [items, setItems] = useState<LegendaryTrophy[]>([]);
  const [selected, setSelected] = useState<LegendaryTrophy | null>(null);
  const [celebrate, setCelebrate] = useState<LegendaryTrophy[]>([]);

  useEffect(() => {
    let cancelled = false;
    const url = mode === 'owner' ? '/api/me/legendary' : `/api/users/${userId}/legendary`;
    (async () => {
      try {
        const res = await fetch(url, { headers: authHeaders() });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const list: LegendaryTrophy[] = Array.isArray(data?.legendaries) ? data.legendaries : [];
        if (cancelled) return;
        setItems(list);
        // Celebration : trophees fraichement debloques (mode owner uniquement).
        const ids: string[] = Array.isArray(data?.newlyUnlocked) ? data.newlyUnlocked : [];
        if (ids.length) {
          const fresh = list.filter((t) => ids.includes(t.id));
          if (fresh.length) setCelebrate(fresh);
        }
      } catch { /* hors-ligne : la section reste simplement vide */ }
    })();
    return () => { cancelled = true; };
  }, [mode, userId]);

  useEffect(() => {
    if (!selected && !celebrate.length) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSelected(null); setCelebrate([]); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected, celebrate.length]);

  const unlockedCount = useMemo(() => items.filter((t) => t.unlocked === true || (mode === 'public' && t.unlocked !== false)).length, [items, mode]);

  // Rien à montrer (aucune légende renvoyée, hors-ligne, ou pas encore chargé) :
  // on masque entièrement la section plutôt que d'afficher un cartouche vide.
  if (items.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-xl bg-[#7C3AED] flex items-center justify-center shadow-[0_4px_16px_rgba(124,58,237,0.12)]">
          <Crown className="w-4 h-4 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-sm font-bold tracking-tight text-[#241A14] dark:text-[#FAF8FD] leading-none">{tr('legend.title')}</h2>
          <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] mt-0.5">
            {mode === 'owner'
              ? unlockedCount === 0 ? tr('legend.none') : tr('legend.count', { count: unlockedCount })
              : tr('legend.publicSubtitle')}
          </p>
        </div>
      </div>

      <div className={`grid ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'} gap-3`}>
        {items.map((t) => <TrophyCard key={t.id} t={t} onClick={() => setSelected(t)} />)}
      </div>

      {/* Detail d'une legende (jamais la condition — description poetique seule). */}
      {selected && (
        <div className="fixed inset-0 z-[130] bg-black/70 backdrop-blur-sm flex items-center justify-center p-5" onClick={() => setSelected(null)}>
          <div role="dialog" aria-modal="true" aria-label={selected.name} className={`w-full max-w-sm rounded-3xl border p-6 ${RARITY_STYLE[selected.rarity]} bg-white dark:bg-[#1E1814]`} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${BADGE}`}>{tr(`legend.rarity.${selected.rarity}`)}</span>
              {selected.unlocked === false ? <Lock className="w-6 h-6 text-[#9B78EA]" /> : <span className="text-3xl leading-none">{selected.icon}</span>}
            </div>
            <h3 className="text-lg font-serif font-bold text-[#7C3AED] dark:text-[#B9A2F1] mb-2">{selected.name}</h3>
            <p className="text-sm text-[#6B5A48] dark:text-[#B8A992] leading-relaxed">{selected.description}</p>
            <RarityLine t={selected} className="block mt-3" />
            {selected.unlocked === false && (
              <p className="text-[11px] text-[#6A2FCF] dark:text-[#B9A2F1] font-bold mt-3 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> {tr('legend.notYet')}
              </p>
            )}
            {selected.unlockedDate && (
              <p className="text-[11px] italic text-[#6B5A48] dark:text-[#B8A992] mt-3">{tr('ui.unlockedOn', { date: formatUnlockDate(selected.unlockedDate) })}</p>
            )}
            <button onClick={() => setSelected(null)} className="mt-5 w-full py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-bold whitespace-nowrap">{tr('ui.close')}</button>
          </div>
        </div>
      )}

      {/* CELEBRATION : nouveau deblocage. */}
      {celebrate.length > 0 && (
        <div className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-md flex items-center justify-center p-5 animate-fade-in" onClick={() => setCelebrate([])}>
          <div role="dialog" aria-modal="true" aria-label={tr('legend.unlocked')} className={`relative w-full max-w-sm rounded-[2rem] border p-7 text-center ${RARITY_STYLE[celebrate[0].rarity]} bg-white dark:bg-[#1E1814]`} onClick={(e) => e.stopPropagation()}>
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 flex items-center gap-1 px-3 py-1 rounded-full bg-[#7C3AED] text-white text-[11px] font-bold shadow-[0_4px_16px_rgba(124,58,237,0.12)]">
              <Sparkles className="w-3 h-3" /> {tr('legend.unlocked')}
            </div>
            <div className="text-6xl mt-2 mb-2 animate-scale-up">{celebrate[0].icon}</div>
            <h3 className="text-2xl font-serif font-bold text-[#7C3AED] dark:text-[#B9A2F1]">{celebrate[0].name}</h3>
            <span className={`inline-block mt-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full ${BADGE}`}>{tr(`legend.rarity.${celebrate[0].rarity}`)}</span>
            <p className="text-sm text-[#6B5A48] dark:text-[#B8A992] leading-relaxed mt-3">{celebrate[0].description}</p>
            {celebrate.length > 1 && (
              <p className="text-[11px] text-[#6A2FCF] font-bold mt-3">{tr('legend.more', { count: celebrate.length - 1 })}</p>
            )}
            <button onClick={() => setCelebrate([])} className="mt-5 w-full py-3 rounded-xl bg-[#7C3AED] text-white text-xs font-bold whitespace-nowrap">{tr('legend.magnificent')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

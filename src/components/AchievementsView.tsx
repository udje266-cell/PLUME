/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Écran SUCCÈS dédié : affiche tous les accomplissements de l'utilisateur
 * (lecteur + auteur). Réutilise la logique de génération des succès
 * (utils/achievements). Les succès restent aussi visibles dans le profil.
 */

import { useEffect, useMemo, useState } from 'react';
import { Trophy, Lock, BookOpen, PenTool, Sparkles } from 'lucide-react';
import type { Story, User } from '../types';
import {
  getUserStats,
  generateReaderAchievements,
  generateAuthorAchievements,
  realAuthorStats,
  statsWithRealAuthorData,
  type Achievement,
} from '../utils/achievements';
import LegendaryTrophies from './LegendaryTrophies';

// Date lisible (« 22 juillet 2026 ») au lieu de l'horodatage ISO brut.
function formatUnlockDate(d?: string | null): string {
  if (!d) return '';
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? String(d) : dt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

const RARITY_STYLE: Record<Achievement['rarity'], string> = {
  commun: 'bg-[#FAF8FD] border-[#ECE7F3] dark:bg-[#1E1814] dark:border-[#3A2F27]',
  rare: 'bg-[#F5F2FD] border-[#D7C9F7] dark:bg-[#1E1814] dark:border-[#5626A8]',
  epic: 'bg-[#EBE4FB] border-[#B9A2F1] dark:bg-[#1E1814] dark:border-[#6A2FCF]',
  mythic: 'bg-[#D7C9F7] border-[#8656E6] dark:bg-[#1E1814] dark:border-[#8656E6]',
};
const RARITY_LABEL: Record<Achievement['rarity'], string> = {
  commun: 'Commun', rare: 'Rare', epic: 'Épique', mythic: 'Mythique',
};

function AchievementCard({ a, onClick }: { a: Achievement; onClick: () => void }) {
  const locked = !a.isUnlocked;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative text-left rounded-2xl border p-3 flex flex-col gap-1.5 active:scale-[0.98] transition ${RARITY_STYLE[a.rarity]} ${
        locked ? 'opacity-70' : ''
      }`}
    >
      <div className="flex items-center justify-between">
        <span className={`text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full ${
          locked ? 'bg-[#ECE7F3] text-[#6B5A48]' : 'bg-[#EBE4FB] text-[#5626A8] dark:bg-[#5626A8]/30 dark:text-[#D7C9F7]'
        }`}>
          {RARITY_LABEL[a.rarity]}
        </span>
        {locked
          ? <Lock className="w-3.5 h-3.5 text-[#9B78EA]" />
          : <Trophy className="w-3.5 h-3.5 text-[#7C3AED]" />}
      </div>
      <h4 className="text-xs font-black text-[#241A14] dark:text-[#FAF8FD] leading-tight">
        {a.title || a.mysteryTitle}
      </h4>
      <p className="text-[10px] text-[#6B5A48] dark:text-[#B8A992] leading-snug line-clamp-3">
        {a.realDesc || a.mysteryDesc}
      </p>
      {!locked && a.unlockedDate && (
        <span className="text-[8px] font-mono text-[#6B5A48] dark:text-[#B8A992] mt-auto pt-1">Débloqué le {formatUnlockDate(a.unlockedDate)}</span>
      )}
    </button>
  );
}

interface AchievementsViewProps {
  currentUser: User;
  /** Œuvres connues : les trophées auteur se calculent sur ces vraies stats. */
  stories?: Story[];
}

export default function AchievementsView({ currentUser, stories }: AchievementsViewProps) {
  const [tab, setTab] = useState<'reader' | 'author'>(
    currentUser.role === 'Auteur' ? 'author' : 'reader',
  );
  const [selected, setSelected] = useState<Achievement | null>(null);

  const allUnlocked = currentUser.role === 'Administrateur';
  const { reader, author } = useMemo(() => {
    const local = getUserStats(currentUser.id, currentUser.role, currentUser.username);
    const stats = stories ? statsWithRealAuthorData(local, realAuthorStats(stories, currentUser.id)) : local;
    return {
      reader: generateReaderAchievements(stats, currentUser.id, allUnlocked),
      author: generateAuthorAchievements(stats, currentUser.id, allUnlocked),
    };
  }, [currentUser.id, currentUser.role, currentUser.username, allUnlocked, stories]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelected(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected]);

  const list = tab === 'reader' ? reader : author;
  const unlocked = list.filter((a) => a.isUnlocked).length;
  // On affiche uniquement les succès OBTENUS : les succès verrouillés sont
  // masqués (compteur global toujours visible en tête).
  const visibleList = list.filter((a) => a.isUnlocked);

  return (
    <div className="px-4 lg:px-10 xl:px-16 py-4 space-y-5 animate-fade-in pb-28">
      <header className="flex items-center gap-2">
        <div className="w-10 h-10 rounded-2xl bg-[#7C3AED] flex items-center justify-center shadow-md">
          <Trophy className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="text-xl font-black tracking-tight text-[#241A14] dark:text-[#FAF8FD]">Succès</h1>
          <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] -mt-0.5">Tes accomplissements de lecture et d'écriture</p>
        </div>
      </header>

      {/* LEGENDES : trophees legendaires (condition cachee) + secrets debloques.
          Section a part, jamais melangee au compteur des succes classiques. */}
      <LegendaryTrophies mode="owner" />

      {/* Sélecteur Lecteur / Auteur */}
      <div className="grid grid-cols-2 gap-2 bg-[#F5F2FD] dark:bg-[#1E1814] p-1 rounded-2xl">
        <button
          onClick={() => setTab('reader')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition ${
            tab === 'reader' ? 'bg-white dark:bg-[#14100D] text-[#6A2FCF] dark:text-[#D7C9F7] shadow-sm' : 'text-[#6B5A48] dark:text-[#B8A992]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" /> Lecteur
        </button>
        <button
          onClick={() => setTab('author')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition ${
            tab === 'author' ? 'bg-white dark:bg-[#14100D] text-[#6A2FCF] dark:text-[#D7C9F7] shadow-sm' : 'text-[#6B5A48] dark:text-[#B8A992]'
          }`}
        >
          <PenTool className="w-3.5 h-3.5" /> Auteur
        </button>
      </div>

      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#6B5A48] dark:text-[#B8A992]">
        <Sparkles className="w-3.5 h-3.5 text-[#7C3AED]" />
        <span>{unlocked} / {list.length} débloqués</span>
        <div className="flex-1 h-1.5 bg-[#ECE7F3] dark:bg-[#14100D] rounded-full overflow-hidden ml-2">
          <div className="h-full bg-[#7C3AED]" style={{ width: `${list.length ? (unlocked / list.length) * 100 : 0}%` }} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {visibleList.map((a) => <AchievementCard key={a.id} a={a} onClick={() => setSelected(a)} />)}
      </div>

      {visibleList.length === 0 && (
        <p className="text-center text-sm text-[#6B5A48] dark:text-[#B8A992] py-12">
          Aucun succès débloqué pour le moment. Lis et écris pour en obtenir !
        </p>
      )}

      {/* Détail d'un succès (description si débloqué, indice sinon). */}
      {selected && (
        <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-5" onClick={() => setSelected(null)}>
          <div role="dialog" aria-modal="true" aria-label={selected.title || selected.mysteryTitle} className={`w-full max-w-sm rounded-3xl border p-6 ${RARITY_STYLE[selected.rarity]} bg-white dark:bg-[#1E1814]`} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-[#EBE4FB] text-[#5626A8] dark:bg-[#5626A8]/30 dark:text-[#D7C9F7]">{RARITY_LABEL[selected.rarity]}</span>
              {selected.isUnlocked ? <Trophy className="w-6 h-6 text-[#7C3AED]" /> : <Lock className="w-6 h-6 text-[#9B78EA]" />}
            </div>
            <h3 className="text-lg font-serif font-black text-[#241A14] dark:text-[#FAF8FD] mb-2">
              {selected.title || selected.mysteryTitle}
            </h3>
            <p className="text-sm text-[#6B5A48] dark:text-[#B8A992] leading-relaxed">
              {selected.realDesc || selected.mysteryDesc}
            </p>
            {!selected.isUnlocked && (
              <p className="text-[11px] text-[#6A2FCF] dark:text-[#B9A2F1] font-bold mt-3 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Pas encore débloqué. Continue pour l'obtenir.
              </p>
            )}
            {selected.isUnlocked && selected.unlockedDate && (
              <p className="text-[10px] font-mono text-[#6B5A48] dark:text-[#B8A992] mt-3">Débloqué le {formatUnlockDate(selected.unlockedDate)}</p>
            )}
            <button onClick={() => setSelected(null)} className="mt-5 w-full py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-black uppercase tracking-wider whitespace-nowrap">Fermer</button>
          </div>
        </div>
      )}
    </div>
  );
}

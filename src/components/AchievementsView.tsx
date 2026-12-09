/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Écran SUCCÈS dédié : affiche tous les accomplissements de l'utilisateur
 * (lecteur + auteur). Réutilise la logique de génération des succès
 * (utils/achievements). Les succès restent aussi visibles dans le profil.
 */

import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Trophy } from 'lucide-react';
import type { Story, User } from '../types';
import {
  getUserStats,
  realAuthorStats,
  statsWithRealAuthorData,
  type AuthorActivityStats,
} from '../utils/achievements';
import { computeTrophies, markTrophiesSeen } from '../utils/trophies';
import LegendaryTrophies from './LegendaryTrophies';
import TrophyBoard from './trophies/TrophyBoard';

interface AchievementsViewProps {
  currentUser: User;
  /** Œuvres connues : les trophées auteur se calculent sur ces vraies stats. */
  stories?: Story[];
  /** Stats auteur reelles calculees par le serveur (abonnes, horaires...). */
  authorActivity?: AuthorActivityStats | null;
}

export default function AchievementsView({ currentUser, stories, authorActivity }: AchievementsViewProps) {
  const { t, i18n } = useTranslation('achievements');
  const allUnlocked = currentUser.role === 'Administrateur';
  const trophies = useMemo(() => {
    const local = getUserStats(currentUser.id, currentUser.role, currentUser.username);
    const stats = stories
      ? statsWithRealAuthorData(local, realAuthorStats(stories, currentUser.id), authorActivity)
      : (authorActivity ? { ...local, ...authorActivity } : local);
    return computeTrophies(stats, allUnlocked);
    // i18n.language : retraduit les titres au changement de langue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id, currentUser.role, currentUser.username, allUnlocked, stories, authorActivity, i18n.language]);

  // Ce qui est affiche ne sera plus jamais annonce comme « nouveau ».
  useEffect(() => { markTrophiesSeen(currentUser.id, trophies); }, [currentUser.id, trophies]);

  return (
    <div className="px-4 lg:px-10 xl:px-16 py-4 space-y-5 animate-fade-in pb-28 max-w-3xl">
      <header className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#9B78EA] to-[#6A2FCF] flex items-center justify-center shadow-[0_4px_16px_rgba(124,58,237,0.25)]">
          <Trophy className="w-5 h-5 text-white" aria-hidden />
        </div>
        <div>
          <h1 className="font-serif text-2xl font-bold tracking-tight text-[#241A14] dark:text-[#FAF8FD]">{t('trophies.ui.title')}</h1>
          <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{t('trophies.ui.subtitle')}</p>
        </div>
      </header>

      {/* LEGENDES : trophees legendaires (condition cachee), section a part. */}
      <LegendaryTrophies mode="owner" />

      <TrophyBoard trophies={trophies} defaultCategory={currentUser.role === 'Auteur' ? 'author' : 'reader'} />
    </div>
  );
}

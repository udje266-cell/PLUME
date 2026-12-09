import React, { useRef, useEffect } from 'react';
import { UserStats, hydrateUserStats, getUserStats, saveUserStats } from '../utils/achievements';
import { computeTrophies, takeTiersToAnnounce, tierLabel, type TrophyTier } from '../utils/trophies';
import { takeNewBanners } from '../utils/commentBanners';
import i18n from '../i18n';

const TIER_TO_RARITY: Record<TrophyTier, string> = { bronze: 'commun', silver: 'rare', gold: 'epic' };
import { authHeaders } from './serverSync';
import { type User } from '../types';

export interface UseAchievementStatsDeps {
  currentUser: User | null;
  setUnlockedToasts: React.Dispatch<React.SetStateAction<any[]>>;
}

export function useAchievementStats({ currentUser, setUnlockedToasts }: UseAchievementStatsDeps) {
  // Method to increment stats and evaluate automatic certification dynamically
  // Persistance SERVEUR des statistiques de succes (debounce) : la progression
  // survit desormais au changement d'appareil / vidage de cache.
  const statsPushTimerRef = useRef<any>(null);
  const pushStatsToServer = React.useCallback((userId: string, stats: UserStats) => {
    if (statsPushTimerRef.current) clearTimeout(statsPushTimerRef.current);
    statsPushTimerRef.current = setTimeout(() => {
      fetch(`/api/users/${userId}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ stats }),
      }).catch(() => {});
    }, 1500);
  }, []);

  // A la connexion : on FUSIONNE les stats serveur avec le local (max par
  // compteur, aucune perte) et on repousse le merge vers le serveur.
  const statsHydratedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentUser?.id) return;
    if (statsHydratedRef.current === currentUser.id) return;
    statsHydratedRef.current = currentUser.id;
    const merged = hydrateUserStats(currentUser.id, (currentUser.stats as any) || null);
    pushStatsToServer(currentUser.id, merged);
  }, [currentUser?.id, currentUser?.stats, pushStatsToServer]);

  const handleUpdateAndVerifyUserStats = (updateFn: (stats: UserStats) => void) => {
    if (!currentUser || !currentUser.id) return;

    // Perform state updates
    const nextStats = getUserStats(currentUser.id, currentUser.role, currentUser.username);
    updateFn(nextStats);
    saveUserStats(currentUser.id, nextStats);
    pushStatsToServer(currentUser.id, nextStats);

    // Paliers de trophees nouvellement atteints (bronze -> argent -> or).
    // Un palier n'est annonce qu'UNE fois par compte (registre persistant).
    const nextTrophies = computeTrophies(nextStats, currentUser.role === 'Administrateur');
    // Bannieres de commentaire debloquees par ces paliers (annoncees une fois).
    takeNewBanners(currentUser.id, nextTrophies, false).forEach((b) => {
      const toastId = `banner_${b.id}_${Date.now()}`;
      setUnlockedToasts(prev => [...prev, {
        id: toastId,
        title: String(i18n.t('settings:rewards.banners.newBanner', { name: i18n.t(`settings:rewards.banners.names.${b.id}`) })),
        rarity: 'rare',
        category: 'lecteur',
        realDesc: String(i18n.t('settings:rewards.banners.desc')),
      }]);
      setTimeout(() => setUnlockedToasts(prev => prev.filter(t => t.id !== toastId)), 6000);
    });
    takeTiersToAnnounce(currentUser.id, nextTrophies).forEach((tr) => {
      if (!tr.tier) return;
      const toastId = `${tr.id}_${tr.tier}_${Date.now()}_${Math.random()}`;
      setUnlockedToasts(prev => [...prev, {
        id: toastId,
        title: `${tr.title} · ${tierLabel(tr.tier!)}`,
        rarity: TIER_TO_RARITY[tr.tier!],
        category: tr.category === 'author' ? 'auteur' : 'lecteur',
        realDesc: tr.desc,
      }]);
      // Automatically hide toast after 5 seconds
      setTimeout(() => {
        setUnlockedToasts(prev => prev.filter(t => t.id !== toastId));
      }, 5000);
    });

    // La certification est désormais décidée par le serveur (rôle Auteur +
    // accomplissements réels en base) et renvoyée via /api/auth/me et les réponses
    // d'écriture. Le client ne fabrique ni ne pousse plus isVerified : il se
    // contente de suivre les statistiques/trophées pour l'affichage.
  };

  return { handleUpdateAndVerifyUserStats };
}

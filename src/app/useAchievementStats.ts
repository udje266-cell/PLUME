import React, { useRef, useEffect } from 'react';
import { UserStats, hydrateUserStats, getUserStats, generateAuthorAchievements, generateReaderAchievements, saveUserStats } from '../utils/achievements';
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

    const oldStats = { ...getUserStats(currentUser.id, currentUser.role, currentUser.username) };
    
    // Get list of already unlocked IDs BEFORE update
    const prevAuthorUnlockedIds = generateAuthorAchievements(oldStats, currentUser.id).filter(a => a.isUnlocked).map(a => a.id);
    const prevReaderUnlockedIds = generateReaderAchievements(oldStats, currentUser.id).filter(a => a.isUnlocked).map(a => a.id);

    // Perform state updates
    const nextStats = getUserStats(currentUser.id, currentUser.role, currentUser.username);
    updateFn(nextStats);
    saveUserStats(currentUser.id, nextStats);
    pushStatsToServer(currentUser.id, nextStats);

    // Get list of unlocked achievements AFTER update
    const nextAuthorAchievements = generateAuthorAchievements(nextStats, currentUser.id);
    const nextReaderAchievements = generateReaderAchievements(nextStats, currentUser.id);

    // Detect newly unlocked
    const newlyUnlockedAuthor = nextAuthorAchievements.filter(a => a.isUnlocked && !prevAuthorUnlockedIds.includes(a.id));
    const newlyUnlockedReader = nextReaderAchievements.filter(a => a.isUnlocked && !prevReaderUnlockedIds.includes(a.id));

    // Queue toasts for each newly unlocked achievements
    const allNewlyUnlocked = [...newlyUnlockedAuthor, ...newlyUnlockedReader];
    if (allNewlyUnlocked.length > 0) {
      allNewlyUnlocked.forEach(ach => {
        const toastId = `${ach.id}_${Date.now()}_${Math.random()}`;
        const newToast = {
          id: toastId,
          title: ach.title,
          rarity: ach.rarity,
          category: ach.category === 'author' ? 'auteur' : 'lecteur',
          realDesc: ach.realDesc
        };
        setUnlockedToasts(prev => [...prev, newToast]);
        // Automatically hide toast after 5 seconds
        setTimeout(() => {
          setUnlockedToasts(prev => prev.filter(t => t.id !== toastId));
        }, 5000);
      });
    }

    // La certification est désormais décidée par le serveur (rôle Auteur +
    // accomplissements réels en base) et renvoyée via /api/auth/me et les réponses
    // d'écriture. Le client ne fabrique ni ne pousse plus isVerified : il se
    // contente de suivre les statistiques/trophées pour l'affichage.
  };

  return { handleUpdateAndVerifyUserStats };
}

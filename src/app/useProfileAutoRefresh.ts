import type { AppTab } from './types';
import React, { useEffect } from 'react';
import { User } from '../types';

export interface UseProfileAutoRefreshDeps {
  viewedUser: User | null;
  currentUser: User | null;
  authHeaders: (extra?: Record<string, string>) => Record<string, string>;
  setViewedUser: React.Dispatch<React.SetStateAction<User | null>>;
  setCurrentUser: React.Dispatch<React.SetStateAction<User | null>>;
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  activeTab: AppTab;
}

export function useProfileAutoRefresh({ viewedUser, currentUser, authHeaders, setViewedUser, setCurrentUser, setAllUsers, activeTab }: UseProfileAutoRefreshDeps) {
  // Refresh both profile snapshots when XP changes, without reopening the profile.
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        for (const id of new Set([viewedUser?.id, currentUser?.id].filter(Boolean))) {
          try {
            const response = await fetch(`/api/users/${encodeURIComponent(id!)}`, { headers: authHeaders() });
            if (!response.ok || disposed) continue;
            const fresh: User = await response.json();
            if (disposed) return;
            setViewedUser(prev => prev?.id === fresh.id ? { ...prev, ...fresh } : prev);
            setCurrentUser(prev => prev?.id === fresh.id ? { ...prev, ...fresh } : prev);
            setAllUsers(prev => prev.map(u => u.id === fresh.id ? { ...u, ...fresh } : u));
          } catch { /* retain last known profile while offline */ }
        }
      }, 300);
    };
    window.addEventListener('plume:reading-progress', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    // Ecran cache : pas de requete (laisse la base dormir) ; le retour au premier
    // plan declenche 'focus', donc un rafraichissement.
    const interval = activeTab === 'profile' ? setInterval(() => { if (!document.hidden) refresh(); }, 15_000) : undefined;
    refresh();
    return () => {
      disposed = true; clearTimeout(timer); clearInterval(interval);
      window.removeEventListener('plume:reading-progress', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [viewedUser?.id, currentUser?.id, activeTab]);

  return {  };
}

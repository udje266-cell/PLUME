import type { AppTab } from './types';
import React, { useEffect } from 'react';

export interface UseFriendsRefreshDeps {
  activeTab: AppTab;
  isAuthenticated: boolean;
  authHeaders: (extra?: Record<string, string>) => Record<string, string>;
  setServerFriendIds: React.Dispatch<React.SetStateAction<string[]>>;
}

export function useFriendsRefresh({ activeTab, isAuthenticated, authHeaders, setServerFriendIds }: UseFriendsRefreshDeps) {
  // Rafraichit la liste d'amis (sert au « Nouveau message » qui ne propose que
  // les amis) a chaque ouverture de l'onglet Messages — sinon un ami ajoute en
  // cours de session n'apparaissait qu'apres un rechargement complet.
  useEffect(() => {
    if (activeTab !== 'messages' || !isAuthenticated) return;
    fetch('/api/friends', { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((list) => { if (Array.isArray(list)) setServerFriendIds(list.map((u: any) => u.id)); })
      .catch(() => {});
  }, [activeTab, isAuthenticated]);

  return {  };
}

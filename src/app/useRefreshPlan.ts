import type { AppTab } from './types';
import { authHeaders } from './serverSync';
import React, { useEffect } from 'react';
import { type RefreshResource, dueResources, ALL_RESOURCES, resourcesForTab } from '../utils/refreshPlan';
import { Capacitor } from '@capacitor/core';
import { type User, type Story } from '../types';

export interface UseRefreshPlanDeps {
  setCurrentUser: React.Dispatch<React.SetStateAction<User | null>>;
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  setStories: React.Dispatch<React.SetStateAction<Story[]>>;
  refreshUsersData: () => Promise<User>;
  fetchConversationsList: () => void;
  fetchGroups: () => Promise<void>;
  loadStoriesSummary: () => Promise<void>;
  loadMyStoriesFull: () => Promise<void>;
  loadComments: () => Promise<void>;
  currentUser: User | null;
  hydrateAccountData: (me: User) => Promise<void>;
  lastRefreshRef: React.RefObject<Partial<Record<RefreshResource, number>>>;
  isAuthenticated: boolean;
  refreshUserRef: React.RefObject<string>;
  initLoadedLoggedInRef: React.RefObject<boolean>;
  activeTab: AppTab;
  isAuthenticatedRef: React.RefObject<boolean>;
}

/** Onglets qui affichent les tendances, et cadence de rechargement quand l'app reste ouverte. */
const TRENDS_TABS = new Set(['home', 'explore']);
const TRENDS_REFRESH_MS = 10 * 60_000;

export function useRefreshPlan({ setCurrentUser, setAllUsers, setStories, refreshUsersData, fetchConversationsList, fetchGroups, loadStoriesSummary, loadMyStoriesFull, loadComments, currentUser, hydrateAccountData, lastRefreshRef, isAuthenticated, refreshUserRef, initLoadedLoggedInRef, activeTab, isAuthenticatedRef }: UseRefreshPlanDeps) {
  // Stories creations (for Authors)
  // Recharge l'utilisateur courant depuis le serveur, source de vérité du badge
  // de certification (recalculé côté serveur après les actions d'écriture). On ne
  // synchronise que isVerified pour ne pas écraser d'éventuelles éditions locales.
  const refreshCurrentUser = async () => {
    try {
      const res = await fetch('/api/auth/me', { headers: authHeaders() });
      if (!res.ok) return;
      const me = await res.json();
      setCurrentUser(prev => (prev ? { ...prev, isVerified: me.isVerified } : prev));
      setAllUsers(prev => prev.map(u => (u.id === me.id ? { ...u, isVerified: me.isVerified } : u)));
      setStories(prev => prev.map(s => (s.authorId === me.id ? { ...s, authorVerified: me.isVerified } : s)));
    } catch (e) {
      console.error('[PLUME] Erreur de rafraîchissement du profil :', e);
    }
  };

  // Rafraîchissement global (tirer vers le bas) : recharge comptes, récits,
  // commentaires, conversations et notifications depuis le serveur.
  const handleGlobalRefresh = React.useCallback(async () => {
    try {
      await Promise.all([
        refreshUsersData(),
        fetchConversationsList(),
        fetchGroups(),
        loadStoriesSummary().then(() => loadMyStoriesFull()),
        loadComments(),
        // Données personnelles du compte (notifications, favoris, listes de
        // lecture, progression, amis) : même hydratation qu'au démarrage.
        (async () => {
          if (!currentUser?.id) return;
          await hydrateAccountData(currentUser);
        })(),
      ]);
    } catch (e) {
      console.error('[PLUME] Erreur de rafraîchissement global :', e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  // Rafraichissement CIBLE : chaque onglet ne recharge que SES donnees, avec
  // un delai minimal par ressource (RESOURCE_MIN_INTERVAL_MS). Le temps reel
  // (Socket.io) met l'etat a jour entre deux rafraichissements.
  const refreshersRef = React.useRef<Record<RefreshResource, () => unknown>>({} as Record<RefreshResource, () => unknown>);
  refreshersRef.current = {
    users: () => refreshUsersData(),
    account: () => (currentUser ? hydrateAccountData(currentUser) : undefined),
    stories: () => loadStoriesSummary(),
    mine: () => loadMyStoriesFull(),
    comments: () => loadComments(),
    conversations: () => fetchConversationsList(),
    groups: () => fetchGroups(),
  };
  const runRefresh = React.useCallback((wanted: RefreshResource[]) => {
    const now = Date.now();
    const due = dueResources(wanted, lastRefreshRef.current, now);
    if (!due.length) return;
    lastRefreshRef.current = { ...lastRefreshRef.current, ...Object.fromEntries(due.map((r) => [r, now])) };
    // `mine` apres `stories` : la liste resume ne doit pas ecraser le texte complet.
    const ordered = due.includes('mine') && due.includes('stories') ? due.filter((r) => r !== 'mine') : due;
    ordered.forEach((r) => {
      const p = Promise.resolve(refreshersRef.current[r]?.());
      if (r === 'stories' && due.includes('mine')) p.then(() => refreshersRef.current.mine());
      p.catch((e) => console.error(`[PLUME] Erreur de rafraichissement (${r}) :`, e));
    });
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) return;
    if (refreshUserRef.current !== currentUser.id) {
      // Nouvel utilisateur (connexion) : tout recharger, sauf ce que le
      // chargement initial vient de faire pour CE compte.
      const keep = refreshUserRef.current === null && initLoadedLoggedInRef.current;
      if (!keep) lastRefreshRef.current = {};
      initLoadedLoggedInRef.current = false;
      refreshUserRef.current = currentUser.id;
      runRefresh(ALL_RESOURCES);
      return;
    }
    runRefresh(resourcesForTab(activeTab));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, isAuthenticated, currentUser?.id]);

  // Retour au premier plan (web : visibilitychange ; natif : appStateChange).
  const activeTabRef = React.useRef(activeTab);
  activeTabRef.current = activeTab;
  useEffect(() => {
    const onForeground = () => {
      // Visiteur non connecte : on recharge quand meme la liste des recits
      // (tendances a jour), sans les donnees de compte.
      if (!isAuthenticatedRef.current || !refreshUserRef.current) {
        if (resourcesForTab(activeTabRef.current).includes('stories')) runRefresh(['stories']);
        return;
      }
      runRefresh([...resourcesForTab(activeTabRef.current), 'conversations', 'groups', 'account']);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') onForeground(); };
    document.addEventListener('visibilitychange', onVisible);
    let removeNative: (() => void) | undefined;
    let cancelled = false;
    if (Capacitor.isNativePlatform()) {
      import('@capacitor/app').then(({ App: CapApp }) => CapApp.addListener('appStateChange', ({ isActive }) => { if (isActive) onForeground(); }))
        .then((sub) => { if (cancelled) sub.remove(); else removeNative = () => { sub.remove(); }; })
        .catch(() => { /* plugin indisponible */ });
    }
    // App restee ouverte : les tendances sont recalculees chaque heure par le
    // serveur, on recharge la liste toutes les 10 min sur l'accueil et
    // l'Explorer (seulement si l'ecran est visible).
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (TRENDS_TABS.has(activeTabRef.current)) runRefresh(['stories']);
    }, TRENDS_REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      removeNative?.();
    };
  }, [runRefresh]);

  return { refreshCurrentUser, handleGlobalRefresh };
}

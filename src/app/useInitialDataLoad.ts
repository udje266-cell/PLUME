import React, { useEffect } from 'react';
import { restoreAuthToken } from '../utils/auth';
import { type User } from '../types';
import { type RefreshResource } from '../utils/refreshPlan';

export interface UseInitialDataLoadDeps {
  lastRefreshRef: React.RefObject<Partial<Record<RefreshResource, number>>>;
  initLoadedLoggedInRef: React.RefObject<boolean>;
  setTokenRestored: React.Dispatch<React.SetStateAction<boolean>>;
  waitForServerAwake: () => Promise<void>;
  refreshUsersData: () => Promise<User>;
  hydrateAccountData: (me: User) => Promise<void>;
  loadStoriesSummary: () => Promise<void>;
  loadComments: () => Promise<void>;
  fetchConversationsList: () => void;
  fetchGroups: () => Promise<void>;
}

export function useInitialDataLoad({ lastRefreshRef, initLoadedLoggedInRef, setTokenRestored, waitForServerAwake, refreshUsersData, hydrateAccountData, loadStoriesSummary, loadComments, fetchConversationsList, fetchGroups }: UseInitialDataLoadDeps) {
  // Fetch initial data from Express API on first load
  useEffect(() => {
    const fetchApiData = async () => {
      // Ressources chargées ici : le rafraîchissement par onglet ne les
      // redemandera pas avant l'intervalle minimal.
      const startedLoggedIn = localStorage.getItem('plume_is_logged_in') === 'true';
      const t0 = Date.now();
      lastRefreshRef.current = startedLoggedIn
        ? { users: t0, account: t0, stories: t0, comments: t0, conversations: t0, groups: t0 }
        : { stories: t0 };
      initLoadedLoggedInRef.current = startedLoggedIn;
      try {
        // 0. Natif : réhydrate le token persistant avant tout appel authentifié
        //    (le cookie httpOnly n'existe pas hors web same-origin).
        await restoreAuthToken();
        // Le token mémoire est prêt → débloque la (re)connexion du socket temps
        // réel, qui sinon démarrerait sans token et resterait non authentifié.
        setTokenRestored(true);

        // 0bis. Serveur endormi (plan gratuit) ? On attend son réveil avec un
        // écran dédié plutôt que de laisser toutes les requêtes échouer en série.
        await waitForServerAwake();

        // 1. Fetch Users & Me — routes réservées aux membres : on ne les appelle
        // pas avant la connexion (sinon 401 inutiles sur l'écran de connexion).
        const loggedIn = localStorage.getItem('plume_is_logged_in') === 'true';
        const me = loggedIn ? await refreshUsersData() : null;

        if (loggedIn && me) {
          await hydrateAccountData(me);
        }

        // 2. Fetch Stories (format résumé : le texte est chargé à la demande)
        await loadStoriesSummary();

        if (!loggedIn) return;
        // 3. Fetch Comments
        await loadComments();

        // 4. Fetch Conversations & groupes
        fetchConversationsList();
        fetchGroups();
      } catch (err) {
        console.error('[PLUME] Erreur de chargement des données depuis l\'API backend, secours local activé.', err);
      }
    };
    fetchApiData();
  }, []);

  return {  };
}

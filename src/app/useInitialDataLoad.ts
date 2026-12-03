import React, { useEffect } from 'react';
import { restoreAuthToken } from '../utils/auth';
import { type User } from '../types';
import { type RefreshResource } from '../utils/refreshPlan';
import { retryDelayMs } from '../utils/bootCache';

export interface UseInitialDataLoadDeps {
  lastRefreshRef: React.RefObject<Partial<Record<RefreshResource, number>>>;
  initLoadedLoggedInRef: React.RefObject<boolean>;
  setTokenRestored: React.Dispatch<React.SetStateAction<boolean>>;
  setServerWaking: (waking: boolean) => void;
  refreshUsersData: () => Promise<User | null>;
  hydrateAccountData: (me: User) => Promise<void>;
  loadStoriesSummary: () => Promise<void>;
  loadComments: () => Promise<void>;
  fetchConversationsList: () => void;
}

/** Nombre max de relances automatiques de la liste des récits (~3 min cumulées). */
const MAX_STORY_ATTEMPTS = 10;
/** Données secondaires (commentaires, messagerie) : après l'accueil, jamais avant. */
const SECONDARY_DELAY_MS = 1500;
/** Au-delà, la réponse est jugée lente : bandeau « Connexion au serveur… ». */
const SLOW_SERVER_MS = 3000;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Chargement initial NON BLOQUANT : l'accueil s'affiche tout de suite à partir
 * du cache local ; les requêtes essentielles partent EN PARALLÈLE et mettent
 * l'écran à jour en silence. La liste des récits est relancée automatiquement
 * (serveur endormi, réseau, 5xx…) avec un petit bandeau « Connexion au serveur… ».
 */
export function useInitialDataLoad({ lastRefreshRef, initLoadedLoggedInRef, setTokenRestored, setServerWaking, refreshUsersData, hydrateAccountData, loadStoriesSummary, loadComments, fetchConversationsList }: UseInitialDataLoadDeps) {
  useEffect(() => {
    let cancelled = false;
    const loadStoriesWithRetry = async () => {
      // Réponse lente (serveur gratuit qui se réveille) : bandeau discret au bout
      // de quelques secondes, sans attendre l'échec.
      const slowTimer = setTimeout(() => { if (!cancelled) setServerWaking(true); }, SLOW_SERVER_MS);
      try { await loadStoriesAttempts(); } finally { clearTimeout(slowTimer); }
    };
    const loadStoriesAttempts = async () => {
      for (let attempt = 0; attempt < MAX_STORY_ATTEMPTS && !cancelled; attempt++) {
        try {
          await loadStoriesSummary();
          setServerWaking(false);
          return;
        } catch (err) {
          // Premier échec : le serveur dort probablement (plan gratuit) → bandeau discret.
          setServerWaking(true);
          if (attempt === MAX_STORY_ATTEMPTS - 1) console.error('[PLUME] Liste des récits indisponible :', err);
          await wait(retryDelayMs(attempt));
        }
      }
      setServerWaking(false);
    };

    const loadAccount = async (loggedIn: boolean) => {
      if (!loggedIn) return;
      const me = await refreshUsersData();
      if (me && !cancelled) await hydrateAccountData(me);
    };

    const fetchApiData = async () => {
      const startedLoggedIn = localStorage.getItem('plume_is_logged_in') === 'true';
      const t0 = Date.now();
      lastRefreshRef.current = startedLoggedIn
        ? { users: t0, account: t0, stories: t0, comments: t0, conversations: t0, groups: t0 }
        : { stories: t0 };
      initLoadedLoggedInRef.current = startedLoggedIn;
      try {
        // Natif : réhydrate le token persistant avant tout appel authentifié.
        await restoreAuthToken();
        setTokenRestored(true);
        const loggedIn = localStorage.getItem('plume_is_logged_in') === 'true';
        // Essentiel, en parallèle : récits (accueil) + compte.
        const essentials = Promise.all([loadStoriesWithRetry(), loadAccount(loggedIn).catch((e) => console.error('[PLUME] Compte :', e))]);
        if (!loggedIn) { await essentials; return; }
        // Secondaire : différé, ne retarde jamais l'affichage de l'accueil.
        await wait(SECONDARY_DELAY_MS);
        if (cancelled) return;
        loadComments().catch((e) => console.error('[PLUME] Commentaires :', e));
        fetchConversationsList();
        // Groupes : chargés par useGroupActions (différé), pas de doublon ici.
        await essentials;
      } catch (err) {
        console.error('[PLUME] Erreur de chargement initial, données locales conservées.', err);
      }
    };
    fetchApiData();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

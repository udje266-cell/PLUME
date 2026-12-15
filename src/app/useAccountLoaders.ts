import { ensureSimulatorAccounts, mergeLocalUserEdit, getFavoritesStorageKey, readUserScopedValue, getCurrentlyReadingStorageKey, getCompletedStorageKey, getReadLaterStorageKey, getReadChaptersStorageKey } from './userStorage';
import { User, Story, type AppNotification } from '../types';
import { setAuthToken } from '../utils/auth';
import { mapServerNotification, mergeNotificationReads } from './notificationMapping';
import { saveUsersCache } from '../utils/bootCache';
import React from 'react';

export interface UseAccountLoadersDeps {
  authHeaders: (extra?: Record<string, string>) => Record<string, string>;
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  setCurrentUser: React.Dispatch<React.SetStateAction<User | null>>;
  setIsAuthenticated: React.Dispatch<React.SetStateAction<boolean>>;
  currentUser: User | null;
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  setFavorites: React.Dispatch<React.SetStateAction<string[]>>;
  setLastReadProgress: React.Dispatch<React.SetStateAction<{ storyId: string; chapterId: string } | null>>;
  mutateServer: (method: "POST" | "PUT" | "DELETE", path: string, body?: any, key?: string) => void;
  setCurrentlyReading: React.Dispatch<React.SetStateAction<string[]>>;
  setCompletedStories: React.Dispatch<React.SetStateAction<string[]>>;
  setReadLater: React.Dispatch<React.SetStateAction<string[]>>;
  setReadChapters: React.Dispatch<React.SetStateAction<string[]>>;
  setServerFriendIds: React.Dispatch<React.SetStateAction<string[]>>;
}

export function useAccountLoaders({ authHeaders, setAllUsers, setCurrentUser, setIsAuthenticated, currentUser, setNotifications, setFavorites, setLastReadProgress, mutateServer, setCurrentlyReading, setCompletedStories, setReadLater, setReadChapters, setServerFriendIds }: UseAccountLoadersDeps) {
  const refreshUsersData = async () => {
    try {
      // Envoi du token : le backend n'inclut les emails que pour un administrateur.
      // /api/users et /api/auth/me EN PARALLÈLE (une seule attente réseau).
      const loggedInAtStart = localStorage.getItem('plume_is_logged_in') === 'true';
      const mePromise = loggedInAtStart ? fetch('/api/auth/me', { headers: authHeaders() }) : null;
      mePromise?.catch(() => { /* traité plus bas */ });
      const usersRes = await fetch('/api/users', { headers: authHeaders() });
      if (usersRes.ok) {
        const fetchedUsers = await usersRes.json();
        const mergedUsers = ensureSimulatorAccounts(fetchedUsers as User[]);
        setAllUsers(mergedUsers);
        saveUsersCache(mergedUsers);
        
        const loggedIn = localStorage.getItem('plume_is_logged_in') === 'true';
        if (loggedIn) {
          // Le cookie httpOnly est envoyé automatiquement ; /auth/me confirme la session.
          const meRes = await (mePromise ?? fetch('/api/auth/me', { headers: authHeaders() }));
          if (meRes.ok) {
            const me = mergeLocalUserEdit(await meRes.json(), true);
            if (me && me.id) {
              setCurrentUser(me);
              localStorage.setItem('plume_current_user', JSON.stringify(me));
              setIsAuthenticated(true);
              return me;
            }
            // Réponse inexploitable : on retombe sur l'utilisateur en cache si possible.
            const cached = mergedUsers.find((u: User) => u.id === currentUser?.id);
            if (cached) setCurrentUser(cached);
          } else if (meRes.status === 401) {
            setAuthToken(null);
            setIsAuthenticated(false);
          }
        } else {
          const savedCurrentUser = localStorage.getItem('plume_current_user');
          if (savedCurrentUser) {
            const parsed = JSON.parse(savedCurrentUser) as User;
            const freshUser = mergedUsers.find((u: User) => u.id === parsed.id);
            if (freshUser) setCurrentUser(freshUser);
          }
        }
      }
    } catch (err) {
      console.error('[PLUME] Erreur de rafraîchissement des utilisateurs', err);
    }
    return null;
  };

  // Hydrate les données PERSONNELLES du compte depuis le serveur (favoris,
  // notifications, état de lecture partagé, amis). Chaque bloc est isolé : un
  // échec réseau sur l'un n'empêche pas les autres. Appelée au DÉMARRAGE et à
  // la CONNEXION en cours de session (sans elle, un login sans redémarrage
  // gardait des données purement locales, divergentes entre app et PWA).
  const hydrateAccountData = async (me: User) => {
    const headers = authHeaders();
    const safe = async (fn: () => Promise<void>) => { try { await fn(); } catch { /* le local reste en place */ } };

    await Promise.all([
      safe(async () => {
        const notifRes = await fetch(`/api/notifications/${me.id}`, { headers });
        if (!notifRes.ok) return;
        const serverNotifs = await notifRes.json();
        const fromServer = serverNotifs.map(mapServerNotification).slice(0, 120);
        let local: AppNotification[] = [];
        try { local = JSON.parse(localStorage.getItem('plume_notifications') || '[]'); } catch { /* cache illisible */ }
        const { merged, resendIds } = mergeNotificationReads(fromServer, Array.isArray(local) ? local : []);
        setNotifications(merged);
        localStorage.setItem('plume_notifications', JSON.stringify(merged));
        // Le serveur avait rate un « marquer comme lu » : on le lui redit.
        if (resendIds.length) mutateServer('PUT', `/api/notifications/${me.id}/read-all`, { ids: resendIds.slice(0, 500) });
      }),
      safe(async () => {
        const favRes = await fetch('/api/me/favorites', { headers });
        if (!favRes.ok) return;
        const favStories = await favRes.json();
        const favIds = favStories.map((s: Story) => s.id);
        setFavorites(favIds);
        localStorage.setItem(getFavoritesStorageKey(me.id), JSON.stringify(favIds));
      }),
      safe(async () => {
        // Position de reprise (dernier chapitre OUVERT). NB : on ne marque PLUS
        // les chapitres « lus » depuis cet historique d'ouverture — c'était la
        // cause du « 100 % » qui réapparaissait après re-synchronisation.
        const histRes = await fetch('/api/me/history?latest=1', { headers });
        if (!histRes.ok) return;
        const history = await histRes.json();
        const latest = history[0];
        if (latest?.storyId && latest?.chapterId) {
          setLastReadProgress({ storyId: latest.storyId, chapterId: latest.chapterId });
        }
      }),
      safe(async () => {
        // État de lecture PARTAGÉ entre appareils : listes + chapitres
        // réellement lus (défilés jusqu'au bout).
        const stateRes = await fetch('/api/me/reading-state', { headers });
        if (!stateRes.ok) return;
        const st = await stateRes.json();

        const applyList = (
          serverIds: string[],
          list: 'currently' | 'completed' | 'later',
          localIds: string[],
          setter: React.Dispatch<React.SetStateAction<string[]>>,
        ) => {
          // Migration douce : si le serveur ne connaît encore RIEN pour cette
          // liste alors que l'appareil a un historique local, on pousse le
          // local vers le serveur. Sinon le serveur fait foi (les retraits
          // effectués sur un autre appareil se propagent ici).
          if (serverIds.length === 0 && localIds.length > 0) {
            localIds.slice(0, 200).forEach((id) =>
              mutateServer('POST', '/api/me/reading-list', { storyId: id, list, active: true }, `rlist:${list}:${id}`));
            setter(localIds);
          } else {
            setter(serverIds);
          }
        };
        applyList(st.currentlyReading || [], 'currently', readUserScopedValue<string[]>(getCurrentlyReadingStorageKey(me.id), 'plume_currently_reading', []), setCurrentlyReading);
        applyList(st.completedStories || [], 'completed', readUserScopedValue<string[]>(getCompletedStorageKey(me.id), 'plume_completed', []), setCompletedStories);
        applyList(st.readLater || [], 'later', readUserScopedValue<string[]>(getReadLaterStorageKey(me.id), 'plume_read_later', []), setReadLater);
        // Récits commencés hors listes explicites : « En cours », comme dans la
        // Bibliothèque (sinon le profil affichait une étagère vide).
        const listed = new Set<string>([...(st.completedStories || []), ...(st.readLater || [])]);
        const startedIds = (st.started || []).filter((id: string) => !listed.has(id));
        if (startedIds.length) setCurrentlyReading(prev => Array.from(new Set([...prev, ...startedIds])));

        // Chapitres réellement lus : UNION serveur + local (un fait acquis ne se
        // « dé-lit » pas), et on pousse au serveur ceux qu'il ne connaît pas.
        const serverKeys: string[] = (st.fullyRead || []).map((r: any) => `${me.id}:${r.storyId}:${r.chapterId}`);
        const serverSet = new Set(serverKeys);
        const localKeys = readUserScopedValue<string[]>(getReadChaptersStorageKey(me.id), 'plume_read_chapters', []);
        localKeys
          .filter((key) => key.startsWith(`${me.id}:`) && !serverSet.has(key))
          .slice(0, 200)
          .forEach((key) => {
            const parts = key.split(':');
            const storyId = parts[1];
            const chapterId = parts[2];
            if (storyId && chapterId) mutateServer('POST', `/api/stories/${storyId}/chapters/${chapterId}/complete`, undefined, `chread:${chapterId}`);
          });
        setReadChapters(Array.from(new Set([...localKeys, ...serverKeys])));
      }),
      safe(async () => {
        const friendsRes = await fetch('/api/friends', { headers });
        if (!friendsRes.ok) return;
        const friendsUsers = await friendsRes.json();
        setServerFriendIds(friendsUsers.map((u: User) => u.id));
      }),
    ]);
  };

  return { refreshUsersData, hydrateAccountData };
}

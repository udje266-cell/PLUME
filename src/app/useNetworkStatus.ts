import { useState, useRef, useEffect } from 'react';
import { queueLength, flushQueue, onQueueChange, setQueueOwner } from '../utils/offlineQueue';
import { type User } from '../types';

export interface UseNetworkStatusDeps {
  isAuthenticated: boolean;
  currentUser: User | null;
}

export function useNetworkStatus({ isAuthenticated, currentUser }: UseNetworkStatusDeps) {
  // Détection hors-ligne : on prévient l'utilisateur quand le réseau tombe
  // (l'app reste utilisable en lecture grâce aux livres téléchargés + caches).
  const [isOffline, setIsOffline] = useState<boolean>(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  // Session expirée CONFIRMÉE (un 401 en cours d'usage, re-vérifié par une sonde
  // /api/auth/me) : bannière + reconnexion, au lieu d'échouer en silence.
  const [sessionExpired, setSessionExpired] = useState(false);
  const sessionProbeAtRef = useRef(0);

  // Serveur injoignable / en cours de réveil (plan gratuit Render : 30-60 s).
  // Piloté par le chargement initial (relances) : petit bandeau discret, le
  // contenu en cache reste affiché et utilisable.
  const [serverWaking, setServerWaking] = useState(false);
  const [pendingActions, setPendingActions] = useState<number>(() => queueLength());
  useEffect(() => {
    const goOnline = () => { setIsOffline(false); flushQueue(); };
    const goOffline = () => setIsOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    // Suit le nombre d'actions en attente (pour le bandeau) + rejeu au démarrage.
    const off = onQueueChange(setPendingActions);
    flushQueue();
    // Nouvel essai regulier tant qu'il reste des actions : un echec passager
    // (serveur en cours de redemarrage) ne doit pas laisser la file bloquee
    // jusqu'au prochain lancement de l'app.
    const retry = window.setInterval(() => { if (queueLength() > 0) flushQueue(); }, 30_000);
    const onVisible = () => { if (document.visibilityState === 'visible' && queueLength() > 0) flushQueue(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(retry);
      off();
    };
  }, []);

  // Rejeu de la file dès que la session est prête (token disponible).
  // La file est liee au compte : seules ses actions sont conservees/rejouees.
  useEffect(() => {
    const ownerUserId = isAuthenticated && currentUser?.id ? currentUser.id : null;
    setQueueOwner(ownerUserId);
    if (ownerUserId) flushQueue();
  }, [isAuthenticated, currentUser?.id]);

  return { isOffline, sessionExpired, setSessionExpired, sessionProbeAtRef, serverWaking, setServerWaking, pendingActions };
}

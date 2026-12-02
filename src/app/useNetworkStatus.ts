import { useState, useRef, useEffect } from 'react';
import { API_BASE } from '../utils/api';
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

  // Réveil du serveur (plan gratuit Render : ~30-60 s de démarrage à froid).
  // Sans cet écran, la première visite semblait MORTE : rien ne se chargeait,
  // sans aucun message. On sonde /healthz ; s'il ne répond pas vite alors que
  // le réseau est là, on affiche un écran d'attente animé jusqu'au réveil.
  const [serverWaking, setServerWaking] = useState(false);
  const waitForServerAwake = async (): Promise<void> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return; // hors-ligne : autre bandeau
    // URL ABSOLUE en natif : /healthz n'est pas réécrit par l'intercepteur
    // (qui ne préfixe que /api) — sinon l'APK sonderait sa propre WebView.
    const healthUrl = `${API_BASE || ''}/healthz`;
    const probe = async (timeoutMs: number): Promise<boolean> => {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), timeoutMs);
        const res = await fetch(healthUrl, { signal: ctrl.signal, cache: 'no-store' });
        clearTimeout(t);
        return res.ok;
      } catch {
        return false;
      }
    };
    // Réponse rapide → serveur déjà éveillé, aucun écran.
    if (await probe(2500)) return;
    setServerWaking(true);
    // On re-sonde ~80 s max (réveil Render typique : 30-60 s). Au-delà, on rend
    // la main : l'app fonctionne avec ses données locales (livres téléchargés).
    for (let i = 0; i < 15; i++) {
      if (await probe(4000)) break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    setServerWaking(false);
  };
  const [pendingActions, setPendingActions] = useState<number>(() => queueLength());
  useEffect(() => {
    const goOnline = () => { setIsOffline(false); flushQueue(); };
    const goOffline = () => setIsOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    // Suit le nombre d'actions en attente (pour le bandeau) + rejeu au démarrage.
    const off = onQueueChange(setPendingActions);
    flushQueue();
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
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

  return { isOffline, sessionExpired, setSessionExpired, sessionProbeAtRef, serverWaking, waitForServerAwake, pendingActions };
}

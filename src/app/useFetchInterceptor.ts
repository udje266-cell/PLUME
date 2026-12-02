import React, { useEffect } from 'react';
import { authHeaders } from './serverSync';

export interface UseFetchInterceptorDeps {
  isAuthenticatedRef: React.RefObject<boolean>;
  sessionProbeAtRef: React.RefObject<number>;
  setSessionExpired: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useFetchInterceptor({ isAuthenticatedRef, sessionProbeAtRef, setSessionExpired }: UseFetchInterceptorDeps) {
  // Wrap fetch globally to catch 401 errors
  useEffect(() => {
    const originalFetch = window.fetch;
    // Routes pour lesquelles un 401 est NORMAL et ne doit JAMAIS déclencher le
    // message « session expirée » : connexion/OTP (échec de saisie) et la sonde
    // de session /api/auth/me (un 401 y signifie simplement « pas connecté »,
    // déjà géré silencieusement par refreshUsersData au démarrage).
    const ignore401 = (url: string) =>
      url.includes('/api/auth/login') ||
      url.includes('/api/auth/verify-otp') ||
      url.includes('/api/auth/otp/request') ||
      url.includes('/api/auth/me');

    window.fetch = async (input, init) => {
      const response = await originalFetch(input, init);
      // IMPORTANT : on NE déconnecte JAMAIS automatiquement sur un 401 reçu en
      // cours d'usage. C'était la cause de la boucle de connexion : un seul 401
      // transitoire (requête bancale, serveur froid, course juste après le
      // login) suffisait à détruire une session pourtant valide. La validité de
      // session est vérifiée UNIQUEMENT au démarrage (bootstrap + filet /auth/me)
      // et lors d'une déconnexion explicite par l'utilisateur. Ici, on se
      // contente de tracer le 401 ; la requête concernée échoue simplement.
      if (response.status === 401) {
        const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (!ignore401(urlStr)) {
          console.warn('[AUTH] 401 sur', urlStr, '(vérification de session déclenchée).');
          // CONFIRMATION avant d'alerter : un 401 isolé/transitoire ne suffit
          // pas. On sonde /api/auth/me (au plus 1 fois/minute) ; si la sonde
          // elle-même est en 401/403, la session est réellement morte → bannière
          // « se reconnecter ». Toujours PAS de déconnexion automatique.
          const now = Date.now();
          if (isAuthenticatedRef.current && now - sessionProbeAtRef.current > 60_000) {
            sessionProbeAtRef.current = now;
            originalFetch('/api/auth/me', { headers: authHeaders() })
              .then((r) => { if (r.status === 401 || r.status === 403) setSessionExpired(true); })
              .catch(() => {});
          }
        }
      }
      return response;
    };
    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  return {  };
}

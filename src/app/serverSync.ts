import { authHeaders as sharedAuthHeaders } from '../utils/auth';
import { enqueueAction } from '../utils/offlineQueue';

// L'authentification repose sur un cookie httpOnly (rechargement) + un token
// gardé en mémoire et envoyé en en-tête pour la session active. Le token
// n'est jamais écrit dans localStorage (atténuation XSS).
export const authHeaders = (extra: Record<string, string> = {}) => sharedAuthHeaders(extra);

// Synchronisation serveur d'une action IDEMPOTENTE, tolérante au hors-ligne :
// si le réseau est absent ou que la requête échoue, on met l'action en file
// (offlineQueue) ; elle sera rejouée automatiquement au retour de la connexion.
// `key` fusionne les intentions contraires (ex. like puis unlike du même récit).
export const mutateServer = (
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: any,
  key?: string,
) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueAction({ method, path, body, key });
    return;
  }
  fetch(path, {
    method,
    headers: authHeaders(body ? { 'Content-Type': 'application/json' } : {}),
    body: body ? JSON.stringify(body) : undefined,
  })
    .then((res) => {
      // Erreur serveur passagère (5xx, 408, 429) : mise en file pour rejeu,
      // comme une coupure réseau, au lieu de perdre l'action optimiste.
      if (res.status >= 500 || res.status === 408 || res.status === 429) enqueueAction({ method, path, body, key });
    })
    .catch(() => enqueueAction({ method, path, body, key }));
};

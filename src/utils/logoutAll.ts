/**
 * « Me déconnecter de tous les appareils » : POST /api/auth/logout-all.
 * Le serveur invalide toutes les sessions et renvoie un NOUVEAU jeton pour
 * l'appareil courant (champ `token`, ou `accessToken` selon la version).
 * On l'enregistre pour rester connecté ici.
 */
import { setAuthToken } from './auth';

/** Événement émis quand le token de l'appareil courant a été renouvelé. */
export const AUTH_TOKEN_RENEWED_EVENT = 'plume:auth-token-renewed';

export class LogoutAllError extends Error {}

export async function logoutAllDevices(fetchImpl: typeof fetch = fetch): Promise<void> {
  const res = await fetchImpl('/api/auth/logout-all', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  });
  const data: Record<string, unknown> = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new LogoutAllError(typeof data.error === 'string' ? data.error : `HTTP ${res.status}`);
  }
  const token = typeof data.token === 'string' ? data.token : typeof data.accessToken === 'string' ? data.accessToken : null;
  if (!token) return;
  setAuthToken(token);
  // Le serveur a coupé le socket de cet appareil : App le rouvre avec ce token.
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_TOKEN_RENEWED_EVENT));
}

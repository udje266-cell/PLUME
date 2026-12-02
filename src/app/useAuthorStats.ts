import { useState, useEffect } from 'react';
import { type AuthorActivityStats } from '../utils/achievements';
import { authHeaders } from './serverSync';
import { type User } from '../types';

export interface UseAuthorStatsDeps {
  isAuthenticated: boolean;
  currentUser: User | null;
}

export function useAuthorStats({ isAuthenticated, currentUser }: UseAuthorStatsDeps) {
  // Progression de certification d'auteur calculée par le serveur (source de
  // vérité du badge), pour que ProfileView affiche un pourcentage cohérent.
  const [authorCertification, setAuthorCertification] = useState<{ authorPercent: number; authorUnlocked: number } | null>(null);
  // Stats auteur REELLES (abonnes, commentaires recus, horaires d'ecriture...)
  // calculees par le serveur dans le fuseau local de l'appareil.
  const [authorActivity, setAuthorActivity] = useState<AuthorActivityStats | null>(null);
  useEffect(() => {
    if (!isAuthenticated) { setAuthorCertification(null); setAuthorActivity(null); return; }
    const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    fetch(`/api/me/achievement-stats?tz=${tz}`, { headers: authHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (data) setAuthorActivity(data as AuthorActivityStats); })
      .catch(() => {});
    fetch(`/api/me/certification?tz=${tz}`, { headers: authHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (data) setAuthorCertification({ authorPercent: data.authorPercent, authorUnlocked: data.authorUnlocked }); })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, currentUser?.id, currentUser?.isVerified]);

  return { authorCertification, authorActivity };
}

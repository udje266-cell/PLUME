import { useState, useEffect, useRef } from 'react';
import { type AuthorActivityStats } from '../utils/achievements';
import { authHeaders } from './serverSync';
import { type User } from '../types';

export interface UseAuthorStatsDeps {
  isAuthenticated: boolean;
  currentUser: User | null;
  /** Onglet affiché : ces stats ne servent qu'au profil et aux trophées. */
  activeTab: string;
}

const TABS_NEEDING_STATS = new Set(['profile', 'achievements']);

export function useAuthorStats({ isAuthenticated, currentUser, activeTab }: UseAuthorStatsDeps) {
  // Progression de certification d'auteur calculée par le serveur (source de
  // vérité du badge), pour que ProfileView affiche un pourcentage cohérent.
  const [authorCertification, setAuthorCertification] = useState<{ authorPercent: number; authorUnlocked: number } | null>(null);
  // Stats auteur REELLES (abonnes, commentaires recus, horaires d'ecriture...)
  // calculees par le serveur dans le fuseau local de l'appareil.
  const [authorActivity, setAuthorActivity] = useState<AuthorActivityStats | null>(null);
  // Chargées à la DEMANDE (profil/trophées), plus au démarrage ; une seule fois
  // par état du compte (pas de double appel quand isVerified change ailleurs).
  const loadedKeyRef = useRef<string | null>(null);
  const wanted = TABS_NEEDING_STATS.has(activeTab);
  useEffect(() => {
    if (!isAuthenticated) { loadedKeyRef.current = null; setAuthorCertification(null); setAuthorActivity(null); return; }
    const key = `${currentUser?.id}:${currentUser?.isVerified}`;
    if (!wanted || loadedKeyRef.current === key) return;
    loadedKeyRef.current = key;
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
  }, [isAuthenticated, currentUser?.id, currentUser?.isVerified, wanted]);

  return { authorCertification, authorActivity };
}

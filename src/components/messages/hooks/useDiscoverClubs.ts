import React, { useState } from 'react';
import type { Message } from '../../../types';
import { authHeaders } from '../../../utils/auth';
import { useTranslation } from 'react-i18next';

interface UseDiscoverClubsDeps {
  setActiveGroupId: React.Dispatch<React.SetStateAction<string>>;
}

export function useDiscoverClubs({ setActiveGroupId }: UseDiscoverClubsDeps) {
  const { t } = useTranslation('messages');
  // Découverte des groupes PUBLICS (visible & ouvert).
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [publicGroups, setPublicGroups] = useState<Array<{ id: string; name: string; description: string; avatar?: string; memberCount: number; requireApproval: boolean; isMember: boolean; isPending?: boolean }>>([]);
  const [discoverBusy, setDiscoverBusy] = useState(false);
  const [joiningGroupId, setJoiningGroupId] = useState<string | null>(null);
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [discoverError, setDiscoverError] = useState('');

  const openDiscover = async () => {
    setDiscoverOpen(true);
    setDiscoverBusy(true);
    setDiscoverSearch('');
    setDiscoverError('');
    // Le backend Render se met en veille apres 15 min : la 1re requete peut
    // tomber pendant le reveil (502/503) ou juste apres. On RESISTE au reveil a
    // froid en reessayant plusieurs fois avec une attente croissante, plutot que
    // d'afficher une erreur immediate qui laisse croire que le groupe a disparu.
    const delays = [0, 1500, 2500, 4000, 6000]; // ~14 s de tentatives
    let lastStatus = 0;
    try {
      for (let i = 0; i < delays.length; i++) {
        if (delays[i]) await new Promise((r) => setTimeout(r, delays[i]));
        try {
          const res = await fetch('/api/groups/public', { headers: authHeaders() });
          lastStatus = res.status;
          // 401 = jeton invalide (inutile de reessayer) ; on sort avec erreur.
          if (res.status === 401) {
            setDiscoverError(t('discover.sessionExpired'));
            setPublicGroups([]);
            return;
          }
          if (res.ok) {
            const data = await res.json().catch(() => []);
            setPublicGroups(Array.isArray(data) ? data : []);
            setDiscoverError('');
            return;
          }
          // 5xx (reveil Render) -> on laisse la boucle reessayer.
        } catch {
          // Erreur reseau (serveur pas encore joignable) -> on reessaie.
        }
      }
      // Toutes les tentatives ont echoue.
      setDiscoverError(
        lastStatus >= 500 || lastStatus === 0
          ? t('discover.serverWaking')
          : t('discover.loadFailed', { code: lastStatus })
      );
      setPublicGroups([]);
    } finally { setDiscoverBusy(false); }
  };

  // Filtrage LOCAL des groupes publics par la barre de recherche : on ne montre
  // que ceux dont le nom (ou la description) correspond. Les groupes prives ne
  // sont jamais renvoyes par l'API, donc jamais listes ici.
  const filteredPublicGroups = (() => {
    const q = discoverSearch.trim().toLowerCase();
    if (!q) return publicGroups;
    return publicGroups.filter((g) =>
      g.name.toLowerCase().includes(q) || (g.description || '').toLowerCase().includes(q)
    );
  })();

  const joinPublicGroup = async (gid: string) => {
    setJoiningGroupId(gid);
    try {
      const res = await fetch('/api/groups/join', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ groupId: gid }),
      });
      const data = await res.json().catch(() => ({}));
      // Message serveur brut non affiche (non traduit) : libelle localise.
      if (!res.ok) { alert(t('discover.joinFailed')); return; }
      if (data.status === 'pending') {
        alert(t('discover.requestSent'));
        setPublicGroups((prev) => prev.map((g) => g.id === gid ? { ...g, isPending: true } : g));
      } else {
        // Le serveur emet `group_created` -> l'app ajoute le groupe a la liste.
        setPublicGroups((prev) => prev.map((g) => g.id === gid ? { ...g, isMember: true } : g));
        setDiscoverOpen(false);
        if (data.group?.id) { setActiveGroupId(data.group.id); }
      }
    } catch { alert(t('errors.network')); }
    finally { setJoiningGroupId(null); }
  };
  return { discoverOpen, setDiscoverOpen, publicGroups, setPublicGroups, discoverBusy, setDiscoverBusy, joiningGroupId, setJoiningGroupId, discoverSearch, setDiscoverSearch, discoverError, setDiscoverError, openDiscover, filteredPublicGroups, joinPublicGroup };
}

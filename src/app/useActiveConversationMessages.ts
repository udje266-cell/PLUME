import React, { useEffect } from 'react';
import { mergeMessageLists } from './messageLists';
import { type Conversation } from '../types';

export interface UseActiveConversationMessagesDeps {
  conversations: Conversation[];
  activeConversationId: string;
  authHeaders: (extra?: Record<string, string>) => Record<string, string>;
  setConversations: React.Dispatch<React.SetStateAction<Conversation[]>>;
  setConvHasMore: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}

export function useActiveConversationMessages({ conversations, activeConversationId, authHeaders, setConversations, setConvHasMore }: UseActiveConversationMessagesDeps) {
  // Charge l'historique recent quand on ouvre une conversation. Relance aussi
  // quand la conversation apparait dans la liste (ouverte avant d'etre chargee :
  // l'historique recu etait jete et jamais re-applique).
  const activeConvLoaded = conversations.some(c => c.id === activeConversationId);
  useEffect(() => {
    if (!activeConversationId || !activeConvLoaded) return;
    const convId = activeConversationId;

    fetch(`/api/conversations/${convId}/messages?paged=1&limit=80`, { headers: authHeaders() })
      .then(res => {
        if (res.ok) return res.json();
      })
      .then(data => {
        if (data) {
          const fetched = (Array.isArray(data) ? data : (data.messages || [])).map((m: any) => ({ ...m, date: m.createdAt }));
          setConversations(prev => prev.map(c => c.id === convId
            ? { ...c, messages: mergeMessageLists(c.messages || [], fetched) }
            : c));
          setConvHasMore(prev => (prev[convId] === undefined ? { ...prev, [convId]: !Array.isArray(data) && !!data.hasMore } : prev));
        }
      })
      .catch(err => console.error('[PLUME] Erreur chargement messages conversation:', err));
  }, [activeConversationId, activeConvLoaded]);

  return {  };
}

import React from 'react';
import { authHeaders } from './serverSync';
import { mergeMessageLists } from './messageLists';
import { GroupMessage, type User, type Conversation } from '../types';

export interface UseConversationLoadersDeps {
  setConversations: React.Dispatch<React.SetStateAction<Conversation[]>>;
  isAuthenticated: boolean;
  currentUser: User | null;
  conversations: Conversation[];
  setConvHasMore: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  groupMessages: GroupMessage[];
  setGroupMessages: React.Dispatch<React.SetStateAction<GroupMessage[]>>;
  setGroupHasMore: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}

export function useConversationLoaders({ setConversations, isAuthenticated, currentUser, conversations, setConvHasMore, groupMessages, setGroupMessages, setGroupHasMore }: UseConversationLoadersDeps) {
  // La liste des conversations ne renvoie que le DERNIER message de chacune :
  // on le FUSIONNE avec l'historique deja charge (sinon chaque rafraichissement
  // effacait les anciens messages du fil ouvert).
  const fetchConversationsList = React.useCallback(() => {
    fetch('/api/conversations', { headers: authHeaders() })
      .then(res => {
        if (res.ok) return res.json();
      })
      .then(fetched => {
        if (fetched) {
          setConversations(prev => fetched.map((c: any) => {
            const fresh = (c.messages || []).map((m: any) => ({ ...m, date: m.createdAt }));
            const existing = prev.find(p => p.id === c.id);
            return { ...c, messages: mergeMessageLists(existing?.messages || [], fresh) };
          }));
        }
      })
      .catch(err => console.error(err));
  }, [isAuthenticated, currentUser?.id]);

  const loadOlderConversationMessages = async (conversationId: string) => {
    const conv = conversations.find(c => c.id === conversationId);
    const oldest = conv?.messages?.[0];
    const before = oldest ? (oldest.createdAt || oldest.date) : '';
    try {
      const res = await fetch(`/api/conversations/${conversationId}/messages?paged=1&limit=60${before ? `&before=${encodeURIComponent(before)}&beforeId=${encodeURIComponent(oldest!.id)}` : ''}`, { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      const older = (data.messages || []).map((m: any) => ({ ...m, date: m.createdAt }));
      setConversations(prev => prev.map(c => c.id === conversationId ? { ...c, messages: mergeMessageLists(c.messages, older) } : c));
      setConvHasMore(prev => ({ ...prev, [conversationId]: !!data.hasMore }));
    } catch (e) {
      console.error('[PLUME] Erreur chargement anciens messages :', e);
    }
  };

  const loadOlderGroupMessages = async (groupId: string) => {
    const list = groupMessages.filter(m => m.groupId === groupId)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const before = list[0]?.date || '';
    const beforeId = list[0]?.id || '';
    try {
      const res = await fetch(`/api/groups/${groupId}/messages?paged=1&limit=60${before ? `&before=${encodeURIComponent(before)}&beforeId=${encodeURIComponent(beforeId)}` : ''}`, { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      const older: GroupMessage[] = data.messages || [];
      setGroupMessages(prev => {
        const known = new Set(prev.map(m => m.id));
        return [...older.filter(m => !known.has(m.id)), ...prev];
      });
      setGroupHasMore(prev => ({ ...prev, [groupId]: !!data.hasMore }));
    } catch (e) {
      console.error('[PLUME] Erreur chargement anciens messages du groupe :', e);
    }
  };

  return { fetchConversationsList, loadOlderConversationMessages, loadOlderGroupMessages };
}

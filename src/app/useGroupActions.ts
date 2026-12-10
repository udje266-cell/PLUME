import { useEffect } from 'react';
import React from 'react';
import type { TFunction } from 'i18next';
import { ReadingGroup, GroupMessage, type User } from '../types';
import { mergeIncomingGroupMessage } from '../utils/groupMessages';

const GROUPS_STARTUP_DELAY_MS = 2000;

export interface UseGroupActionsDeps {
  isAuthenticated: boolean;
  authHeaders: (extra?: Record<string, string>) => Record<string, string>;
  setGroups: React.Dispatch<React.SetStateAction<ReadingGroup[]>>;
  setGroupMessages: React.Dispatch<React.SetStateAction<GroupMessage[]>>;
  setGroupHasMore: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setGroupReads: React.Dispatch<React.SetStateAction<Record<string, Record<string, string>>>>;
  currentUser: User | null;
  t: TFunction<"app", undefined>;
}

export function useGroupActions({ isAuthenticated, authHeaders, setGroups, setGroupMessages, setGroupHasMore, setGroupReads, currentUser, t }: UseGroupActionsDeps) {
  // ── Groupes de lecture (persistés côté serveur) ─────────────────────────────
  const fetchGroups = async () => {
    try {
      const res = await fetch('/api/groups', { headers: authHeaders() });
      if (!res.ok) return;
      const data: ReadingGroup[] = await res.json();
      setGroups(data);
      // Messages des groupes chargés EN PARALLELE (au lieu d'une boucle séquentielle).
      // Derniers messages de TOUS les groupes en une seule requete (plus de N+1).
      let pages: { id: string; messages: GroupMessage[]; hasMore: boolean }[] = [];
      try {
        const mres = await fetch('/api/groups/recent-messages?limit=100', { headers: authHeaders() });
        if (mres.ok) {
          const body: { groupId: string; messages?: GroupMessage[]; hasMore?: boolean }[] = await mres.json();
          pages = body.map((p) => ({ id: p.groupId, messages: p.messages || [], hasMore: !!p.hasMore }));
        }
      } catch { /* garde l'historique deja charge */ }
      // On CONSERVE les pages plus anciennes deja chargees (et les envois en
      // cours) au lieu d'ecraser tout l'historique a chaque rafraichissement.
      setGroupMessages((prev) => pages.flatMap((p) => {
        const oldest = p.messages.length ? new Date(p.messages[0].date).getTime() : Infinity;
        const known = new Set(p.messages.map((m) => m.id));
        const kept = prev.filter((m) => m.groupId === p.id && !known.has(m.id)
          && (String(m.id).startsWith('gmsg_temp_') || new Date(m.date).getTime() < oldest));
        return [...kept, ...p.messages];
      }));
      setGroupHasMore((prev) => {
        const next = { ...prev };
        // Premier chargement seulement : ensuite, c'est le chargement des pages
        // anciennes qui fait foi (sinon on reafficherait le bouton a tort).
        pages.forEach((p) => { if (next[p.id] === undefined) next[p.id] = p.hasMore; });
        return next;
      });
      // Etat de lecture par membre (accuses de reception groupe).
      try {
        const rr = await fetch('/api/groups/reads', { headers: authHeaders() });
        if (rr.ok) {
          const reads: { groupId: string; userId: string; at: string }[] = await rr.json();
          const map: Record<string, Record<string, string>> = {};
          reads.forEach((r) => { (map[r.groupId] ||= {})[r.userId] = r.at; });
          setGroupReads(map);
        }
      } catch { /* best-effort */ }
    } catch (e) {
      console.error('[PLUME] Erreur chargement groupes :', e);
    }
  };

  const handleCreateGroup = async (payload: { name: string; description?: string; storyId?: string; memberIds?: string[] }): Promise<ReadingGroup | null> => {
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      if (!res.ok) return null;
      const group: ReadingGroup = await res.json();
      setGroups((prev) => (prev.some((g) => g.id === group.id) ? prev : [group, ...prev]));
      return group;
    } catch (e) {
      console.error('[PLUME] Erreur création de groupe :', e);
      return null;
    }
  };

  const handleSendGroupMessage = async (groupId: string, content: string, replyToId?: string | null, isAnnouncement?: boolean) => {
    if (!currentUser) return false;
    // Affichage OPTIMISTE : on montre le message tout de suite, puis on remplace
    // par la version serveur (ou on annule en cas d'echec).
    const tempId = `gmsg_temp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const optimistic: GroupMessage = {
      id: tempId, groupId, senderId: currentUser.id,
      senderName: currentUser.username, senderAvatar: currentUser.avatar || '',
      content, date: new Date().toISOString(), replyToId: replyToId || null,
      isAnnouncement: !!isAnnouncement,
    } as GroupMessage;
    setGroupMessages((prev) => [...prev, optimistic]);
    setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, lastMessage: content, lastMessageDate: optimistic.date } : g)));
    try {
      const res = await fetch(`/api/groups/${groupId}/messages`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ content, replyToId: replyToId || undefined, isAnnouncement: !!isAnnouncement, clientId: tempId }),
      });
      if (!res.ok) {
        setGroupMessages((prev) => prev.filter((m) => m.id !== tempId));
        const d = await res.json().catch(() => ({}));
        alert(d.error || t('errors.messageNotSent'));
        return false;
      }
      const msg: GroupMessage = await res.json();
      setGroupMessages((prev) => mergeIncomingGroupMessage(prev, { ...msg, clientId: tempId, clientKey: tempId }));
      setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, lastMessage: msg.content, lastMessageDate: msg.date } : g)));
      return true;
    } catch (e) {
      console.error('[PLUME] Erreur envoi message de groupe :', e);
      setGroupMessages((prev) => prev.filter((m) => m.id !== tempId));
      return false;
    }
  };

  // Edition / suppression pour tout le monde d'un message de GROUPE.
  const applyGroupMessageUpdate = (updated: GroupMessage) => {
    setGroupMessages((prev) => prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)));
  };
  const handleEditGroupMessage = (messageId: string, content: string) => {
    fetch(`/api/groups/messages/${messageId}`, {
      method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ content }),
    })
      .then(async (res) => { if (res.ok) applyGroupMessageUpdate(await res.json()); else { const d = await res.json().catch(() => ({})); alert(d.error || t('errors.editFailed')); } })
      .catch(() => alert(t('errors.editFailedNetwork')));
  };
  const handleDeleteGroupMessageForEveryone = (messageId: string) => {
    fetch(`/api/groups/messages/${messageId}`, { method: 'DELETE', headers: authHeaders() })
      .then(async (res) => { if (res.ok) applyGroupMessageUpdate(await res.json()); else { const d = await res.json().catch(() => ({})); alert(d.error || t('errors.deleteFailed')); } })
      .catch(() => alert(t('errors.deleteFailedNetwork')));
  };

  // Marque un groupe comme LU (accuses de reception groupe).
  const handleMarkGroupRead = async (groupId: string) => {
    if (!currentUser) return;
    try {
      const response = await fetch(`/api/groups/${groupId}/read`, { method: 'PUT', headers: authHeaders() });
      if (!response.ok) return;
      const { at } = await response.json();
      setGroupReads(previous => ({ ...previous, [groupId]: { ...(previous[groupId] || {}), [currentUser.id]: at } }));
      setGroups(previous => previous.map(group => group.id === groupId ? { ...group, unreadCount: 0 } : group));
    } catch { /* Retain unread badges while disconnected. */ }
  };

  // ----- Gestion des groupes (façon WhatsApp) -----
  const handleUpdateGroup = async (groupId: string, data: { name?: string; description?: string; avatar?: string }) => {
    try {
      const res = await fetch(`/api/groups/${groupId}`, {
        method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(data),
      });
      if (!res.ok) { let m = t('errors.editFailed'); try { const d = await res.json(); if (d.error) m = d.error; } catch {} alert(m); return; }
      const updated = await res.json();
      setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, ...updated } : g)));
    } catch { alert(t('common:networkError')); }
  };
  const handleAddGroupMembers = async (groupId: string, memberIds: string[]) => {
    try {
      const res = await fetch(`/api/groups/${groupId}/members`, {
        method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ memberIds }),
      });
      if (!res.ok) { let m = t('errors.addFailed'); try { const d = await res.json(); if (d.error) m = d.error; } catch {} alert(m); return; }
      const updated = await res.json();
      setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, ...updated } : g)));
    } catch { alert(t('common:networkError')); }
  };
  const handleRemoveGroupMember = async (groupId: string, userId: string) => {
    try {
      const res = await fetch(`/api/groups/${groupId}/members/${userId}`, { method: 'DELETE', headers: authHeaders() });
      if (!res.ok && res.status !== 204) { let m = t('errors.removeFailed'); try { const d = await res.json(); if (d.error) m = d.error; } catch {} alert(m); return; }
      if (userId === currentUser?.id) {
        setGroups((prev) => prev.filter((g) => g.id !== groupId));
      } else {
        setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, members: (g.members || []).filter((id) => id !== userId) } : g)));
      }
    } catch { alert(t('common:networkError')); }
  };

  // Charge les groupes de lecture (persistés côté serveur) à l'authentification.
  // Différé : les groupes ne servent pas à l'accueil, on laisse passer d'abord
  // les requêtes essentielles du démarrage.
  useEffect(() => {
    if (!isAuthenticated) return;
    const timer = setTimeout(() => { fetchGroups(); }, GROUPS_STARTUP_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  return { fetchGroups, handleCreateGroup, handleSendGroupMessage, handleEditGroupMessage, handleDeleteGroupMessageForEveryone, handleMarkGroupRead, handleUpdateGroup, handleAddGroupMembers, handleRemoveGroupMember };
}

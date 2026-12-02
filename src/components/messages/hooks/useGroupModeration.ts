import React from 'react';
import type { Message, User, ReadingGroup } from '../../../types';
import { authHeaders } from '../../../utils/auth';
import { useTranslation } from 'react-i18next';

interface UseGroupModerationDeps {
  activeGroup: ReadingGroup;
  currentUser: User;
  setThreadError: React.Dispatch<React.SetStateAction<string>>;
  setActionMsg: React.Dispatch<React.SetStateAction<Message>>;
}

export function useGroupModeration({ activeGroup, currentUser, setThreadError, setActionMsg }: UseGroupModerationDeps) {
  const { t } = useTranslation('messages');
  // Role de l'utilisateur dans le groupe actif + helpers de moderation (epingle,
  // suppression admin, reactions). Appellent l'API ; le rafraichissement passe
  // par l'event socket group_message_updated gere dans App.
  const GROUP_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
  const GROUP_RANK: Record<string, number> = { owner: 3, admin: 2, moderator: 1, member: 0 };
  const myGroupRole: string = activeGroup
    ? (activeGroup.creatorId === currentUser.id ? 'owner' : (activeGroup.roster?.find((m) => m.userId === currentUser.id)?.role || 'member'))
    : 'member';
  const myGroupRank = GROUP_RANK[myGroupRole] ?? 0;
  const isGroupModPlus = myGroupRank >= GROUP_RANK.moderator;
  // Échec visible (droits, réseau, réveil du serveur) au lieu d'un échec silencieux.
  const groupModApi = async (path: string, method: string, body?: any): Promise<boolean> => {
    try {
      const res = await fetch(path, { method, headers: authHeaders(body ? { 'Content-Type': 'application/json' } : undefined), body: body ? JSON.stringify(body) : undefined });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setThreadError((data && typeof data.error === 'string' && data.error) || t('errors.actionFailed'));
        return false;
      }
      return true;
    } catch {
      setThreadError(t('errors.actionFailed'));
      return false;
    }
  };
  const reactGroupMsg = (id: string, emoji: string) => { groupModApi(`/api/groups/messages/${id}/react`, 'POST', { emoji }); setActionMsg(null); };
  const pinGroupMsg = (m: any) => { groupModApi(`/api/groups/messages/${m.id}/${m.pinned ? 'unpin' : 'pin'}`, 'POST'); setActionMsg(null); };
  const adminDeleteGroupMsg = (id: string) => { groupModApi(`/api/groups/messages/${id}/admin`, 'DELETE'); setActionMsg(null); };
  const isGroupAdminPlus = myGroupRank >= GROUP_RANK.admin;
  return { GROUP_EMOJIS, GROUP_RANK, myGroupRole, myGroupRank, isGroupModPlus, groupModApi, reactGroupMsg, pinGroupMsg, adminDeleteGroupMsg, isGroupAdminPlus };
}

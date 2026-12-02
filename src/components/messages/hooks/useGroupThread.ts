import { useEffect } from 'react';
import type { User, ReadingGroup, GroupMessage, Conversation } from '../../../types';

interface UseGroupThreadDeps {
  groupMessages: GroupMessage[];
  activeGroupId: string;
  isMobile: boolean;
  mobileShowThread: boolean;
  onMarkGroupRead: (groupId: string) => void;
  activeGroup: ReadingGroup;
  groupReads: Record<string, Record<string, string>>;
  currentUser: User;
  activeConv: Conversation;
}

export function useGroupThread({ groupMessages, activeGroupId, isMobile, mobileShowThread, onMarkGroupRead, activeGroup, groupReads, currentUser, activeConv }: UseGroupThreadDeps) {
  // Group messages for active thread (direct chat)
  const threadMessages = activeConv ? activeConv.messages : [];

  // Group messages filter (group chat)
  const activeGroupMessages = groupMessages.filter(
    m => m.groupId === activeGroupId
  ).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  // Ouverture d'un groupe → on le marque comme LU (accuses de reception groupe).
  useEffect(() => {
    if (!activeGroupId || (isMobile && !mobileShowThread)) return;
    const markRead = () => { if (document.visibilityState === 'visible') onMarkGroupRead?.(activeGroupId); };
    markRead();
    document.addEventListener('visibilitychange', markRead);
    window.addEventListener('online', markRead);
    return () => { document.removeEventListener('visibilitychange', markRead); window.removeEventListener('online', markRead); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGroupId, activeGroupMessages.length, isMobile, mobileShowThread]);

  // Un message de groupe est « lu par tous » si chaque AUTRE membre a un dernier
  // accuse de lecture posterieur a la date du message.
  const groupReadByAll = (msgDate: string): boolean => {
    if (!activeGroupId || !activeGroup) return false;
    const reads = groupReads?.[activeGroupId] || {};
    const others = (activeGroup.members || []).filter((id) => id !== currentUser.id);
    if (!others.length) return false;
    const sentAt = new Date(msgDate).getTime();
    return others.every((id) => { const at = reads[id]; return at && new Date(at).getTime() >= sentAt; });
  };
  return { threadMessages, activeGroupMessages, groupReadByAll };
}

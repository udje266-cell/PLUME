import type { AppTab } from './types';
import React, { useEffect } from 'react';
import { type User, type Story } from '../types';
import { commentTargetFrom } from '../utils/commentTarget';

export interface UsePushNavigationDeps {
  setActiveTab: React.Dispatch<React.SetStateAction<AppTab>>;
  setActiveConversationId: React.Dispatch<React.SetStateAction<string>>;
  setSelectedStoryForReading: React.Dispatch<React.SetStateAction<Story | null>>;
  isAuthenticated: boolean;
  currentUser: User | null;
}

export function usePushNavigation({ setActiveTab, setActiveConversationId, setSelectedStoryForReading, isAuthenticated, currentUser }: UsePushNavigationDeps) {
  // Tap sur une notification push → ouvre la messagerie ET la conversation
  // concernee. Sources : utils/push (Capacitor), le Service Worker (web/PWA),
  // et MainActivity (Android, notif de message native) via CustomEvent +
  // variable globale `__plumePendingChat` (pour un demarrage A FROID).
  const openChatFromPush = React.useCallback((conversationId?: string) => {
    setActiveTab('messages');
    if (conversationId) setActiveConversationId(String(conversationId));
  }, []);
  useEffect(() => {
    const onPushOpen = (e: Event) => {
      const d = (e as CustomEvent).detail || {};
      // Commentaire : gere par useCommentTargetNavigation (ouvre le chapitre).
      if (commentTargetFrom(d)) return;
      // Notification de GROUPE -> on ouvre le groupe concerne ; sinon la conversation.
      if (d.groupId) {
        setSelectedStoryForReading(null);
        setActiveConversationId('');
        setActiveTab('messages');
        try { sessionStorage.setItem('plume_pending_group', d.groupId); } catch { /* stockage indisponible */ }
        window.dispatchEvent(new CustomEvent('plume:open-group', { detail: { groupId: d.groupId } }));
        return;
      }
      openChatFromPush(d.conversationId);
    };
    window.addEventListener('plume:push-open', onPushOpen);
    return () => window.removeEventListener('plume:push-open', onPushOpen);
  }, [openChatFromPush]);

  // Demarrage a froid via une notification : la conversation a ouvrir a pu etre
  // posee sur window AVANT le montage de React. On la consomme une fois connecte.
  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;
    const pending = (window as any).__plumePendingChat;
    if (pending) {
      (window as any).__plumePendingChat = null;
      setTimeout(() => openChatFromPush(String(pending)), 300);
    }
  }, [isAuthenticated, currentUser, openChatFromPush]);

  return { openChatFromPush };
}

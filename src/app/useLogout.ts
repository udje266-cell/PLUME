import React from 'react';
import { unregisterPushNotifications } from '../utils/push';
import { clearQueue } from '../utils/offlineQueue';
import { authHeaders } from './serverSync';
import { setAuthToken } from '../utils/auth';
import { clearCustomStickers } from '../utils/stickers';
import { clearDownloadedBooks } from '../utils/offline';
import { clearBootCache } from '../utils/bootCache';
import { type User, type AppNotification, type ReadingGroup, type GroupMessage, type Conversation } from '../types';
import { type RealtimeNotificationToast } from './notificationMapping';

export interface UseLogoutDeps {
  setIsAuthenticated: React.Dispatch<React.SetStateAction<boolean>>;
  setCurrentUser: React.Dispatch<React.SetStateAction<User | null>>;
  setConversations: React.Dispatch<React.SetStateAction<Conversation[]>>;
  setGroupMessages: React.Dispatch<React.SetStateAction<GroupMessage[]>>;
  setGroups: React.Dispatch<React.SetStateAction<ReadingGroup[]>>;
  setGroupReads: React.Dispatch<React.SetStateAction<Record<string, Record<string, string>>>>;
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  setRealtimeToasts: React.Dispatch<React.SetStateAction<RealtimeNotificationToast[]>>;
  setOnlineUserIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setTypingUserIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setRecordingUserIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setGroupTyping: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setGroupRecording: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  typingTimeoutsRef: React.RefObject<Record<string, any>>;
  recordingTimeoutsRef: React.RefObject<Record<string, any>>;
  groupTypingTimeoutsRef: React.RefObject<Record<string, any>>;
  groupRecordingTimeoutsRef: React.RefObject<Record<string, any>>;
}

export function useLogout({ setIsAuthenticated, setCurrentUser, setConversations, setGroupMessages, setGroups, setGroupReads, setNotifications, setRealtimeToasts, setOnlineUserIds, setTypingUserIds, setRecordingUserIds, setGroupTyping, setGroupRecording, typingTimeoutsRef, recordingTimeoutsRef, groupTypingTimeoutsRef, groupRecordingTimeoutsRef }: UseLogoutDeps) {
  // Log Out
  const handleLogout = () => {
    // Dissocie CE jeton d'appareil du compte AVANT de purger la session (l'en-tête
    // d'auth est capté de façon synchrone) : sinon l'appareil continuerait de
    // recevoir les notifications push de l'ancien compte.
    unregisterPushNotifications().catch(() => {});
    // Actions hors ligne en attente : propres a ce compte, jamais rejouees pour le suivant.
    clearQueue();
    // Demande au serveur d'effacer le cookie httpOnly d'authentification.
    fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() }).catch(() => {});
    setAuthToken(null);
    setIsAuthenticated(false);
    setCurrentUser(null);
    localStorage.removeItem('plume_is_logged_in');
    localStorage.removeItem('plume_current_user');
    // Purge les caches encore stockés sous des clés GLOBALES (non scopées par
    // utilisateur) pour éviter qu'ils ne fuitent vers le compte suivant connecté
    // sur le même navigateur. Les favoris et les listes de lecture sont désormais
    // scopés par utilisateur (clés `*_${userId}`) et n'ont plus besoin d'y figurer.
    [
      'plume_notifications',
      'plume_reading_groups',
      'plume_group_messages',
    ].forEach((key) => localStorage.removeItem(key));
    // Stickers et livres téléchargés : clés globales, propres au compte sortant.
    clearCustomStickers();
    clearDownloadedBooks();
    clearBootCache();

    // Purge de l'ETAT EN MEMOIRE : sinon l'utilisateur suivant connecte sur le
    // meme appareil voit brievement les conversations / groupes / indicateurs
    // « en train d'ecrire » du compte precedent avant le rechargement.
    setConversations([]);
    setGroupMessages([]);
    setGroups([]);
    setGroupReads({});
    setNotifications([]);
    setRealtimeToasts([]);
    setOnlineUserIds(new Set());
    setTypingUserIds(new Set());
    setRecordingUserIds(new Set());
    setGroupTyping({});
    setGroupRecording({});
    // Timers de frappe/enregistrement encore en attente : on les annule.
    [typingTimeoutsRef, recordingTimeoutsRef, groupTypingTimeoutsRef, groupRecordingTimeoutsRef].forEach((ref) => {
      Object.values(ref.current || {}).forEach((t) => clearTimeout(t as any));
      ref.current = {};
    });
  };

  return { handleLogout };
}

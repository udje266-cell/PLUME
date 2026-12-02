/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useTranslation } from 'react-i18next';
import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { io, Socket } from 'socket.io-client';
import { 
  Sparkles, 
  BookOpen, 
  PenTool, 
  MessageSquare, 
  History, 
  Flame, 
  Compass, 
  CheckCircle, 
  Award,
  ChevronRight,
  TrendingUp,
  BookmarkCheck
} from 'lucide-react';
import { User, Story, Comment, Message, UserRole, Chapter, AppNotification, ReadingGroup, GroupMessage, Conversation } from './types';
import MainNavigation from './components/MainNavigation';
import TopNav from './components/TopNav';
import SiteFooter from './components/SiteFooter';
import WelcomeBirthdateModal, { type WelcomeSubmit } from './components/WelcomeBirthdateModal';
import { SETTINGS_SECTION_IDS, type SettingsSectionId, type ThemeMode } from './components/settings/types';
import LateralMenu from './components/LateralMenu';
// NB : vues importées en STATIQUE (un seul bundle). Le code-splitting (React.lazy
// + import dynamique) s'est révélé incompatible avec certaines WebView Android de
// l'APK (chunks non chargés → écran de lecture qui ne s'ouvre pas). La fiabilité
// de la lecture prime sur le gain de démarrage.
import ExplorerView from './components/ExplorerView';
import ReadingView from './components/ReadingView';
import WriteView from './components/WriteView';
import MessagesView from './components/MessagesView';
import ProfileView from './components/ProfileView';
import AdminDashboard from './components/AdminDashboard';
import AchievementsView from './components/AchievementsView';
import HomeView from './components/HomeView';
import LibraryView from './components/LibraryView';
import type { ReadingStatus } from './utils/library';
import { messagePreview, unreadMessages } from './utils/inbox';
import { mergeIncomingGroupMessage } from './utils/groupMessages';
import i18n from './i18n';
import AuthView from './components/AuthView';
import CallOverlay from './components/CallOverlay';
import GroupCallOverlay from './components/GroupCallOverlay';
import { CallManager, type CallStatus, type CallPeer } from './utils/webrtcCall';
import { GroupCallManager } from './utils/groupCall';
import { startRingtone, stopRingtone } from './utils/ringtone';
import { normalizeSummaryStory, mergeStoriesKeepingContent, mergeFullStories, applyChapterContent, hasStoryContent } from './utils/storyContent';
import { getDownloadedBook, clearDownloadedBooks } from './utils/offline';
import { ALL_RESOURCES, dueResources, resourcesForTab, type RefreshResource } from './utils/refreshPlan';
import { enqueueAction, flushQueue, queueLength, onQueueChange, setQueueOwner, clearQueue } from './utils/offlineQueue';
import { mergeServerStickers, clearCustomStickers } from './utils/stickers';
import { initPushNotifications, unregisterPushNotifications } from './utils/push';
import { Capacitor } from '@capacitor/core';
import PullToRefresh from './components/PullToRefresh';
import InstallPrompt from './components/InstallPrompt';
import { calculateAge, isUserAgeAllowed } from './utils/age';
import { authHeaders as sharedAuthHeaders, setAuthToken, getAuthToken, restoreAuthToken } from './utils/auth';
import { AUTH_TOKEN_RENEWED_EVENT } from './utils/logoutAll';
import { API_BASE } from './utils/api';
import { applyStatusBarTheme, TOAST_EVENT, TOAST_DURATION_MS } from './utils/native';
import { getBookProgress } from './utils/readingProgress';
import StoryDetailView from './components/StoryDetailView';
import { ensureWebPush } from './utils/pwa';
import { playNotificationSound, showAppNotification, setUnreadBadge, isNotifCategoryEnabled, type NotifType, type NotifCategory } from './utils/notify';
import { generateCoverDataUri } from './utils/coverImage';
import {
  getUserStats,
  saveUserStats,
  hydrateUserStats,
  type AuthorActivityStats,
  UserStats,
  generateReaderAchievements,
  generateAuthorAchievements
} from './utils/achievements';

type RealtimeNotificationToast = {
  id: string;
  title: string;
  message: string;
  type?: string;
};

function mapServerNotificationType(type: string): AppNotification['type'] {
  const map: Record<string, AppNotification['type']> = {
    FOLLOW: 'follow',
    COMMENT: 'comment',
    LIKE: 'like',
    FAVORITE: 'favorite',
    FRIEND_REQUEST: 'friend',
    FRIEND_ACCEPTED: 'friend',
    MESSAGE: 'message',
    COMMENT_REPLY: 'comment',
    NEW_CHAPTER: 'comment',
    NEW_STORY: 'comment', // porte un storyId → le clic ouvre l'œuvre
    // Demande d'adhesion a un groupe : porte un groupId → le clic ouvre le
    // groupe (l'admin y approuve la demande via Reglages → Demandes en attente).
    GROUP_REQUEST: 'message',
    // Signalements reçus par les admins : œuvre (ouvre l'œuvre) / problème technique (ouvre le profil de l'auteur du rapport).
    STORY_REPORT: 'comment',
    SUPPORT_REPORT: 'follow',
  };
  return map[type] || 'follow';
}

function mapServerNotification(n: any): AppNotification {
  const data = n.data && typeof n.data === 'object' ? n.data : {};
  return {
    id: n.id,
    type: mapServerNotificationType(n.type),
    targetUserId: n.userId,
    actorId: data.actorId || '',
    actorName: data.actorName || n.title || 'PLUME',
    actorAvatar: data.actorAvatar || '',
    title: n.title || i18n.t('app:notification.default'),
    message: n.message || '',
    createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : new Date().toISOString(),
    read: Boolean(n.isRead),
    storyId: data.storyId,
    storyTitle: data.storyTitle,
    chapterId: data.chapterId,
    commentId: data.commentId,
    excerpt: data.excerpt,
    conversationId: data.conversationId,
    groupId: data.groupId,
  };
}

// Extraction d'un id de RECIT depuis une URL : chemin App-Link `/r/<id>` OU
// ancienne forme `?recit=<id>` (compat). Idem pour un code de GROUPE (`/g/<code>`
// ou `?joingroup=<code>`). Tolerant aux URL relatives.
function parseRecitId(href: string): string | null {
  try {
    const u = new URL(href, 'https://x');
    const q = u.searchParams.get('recit'); if (q) return q;
    const m = u.pathname.match(/^\/r\/([^/?#]+)/); if (m) return decodeURIComponent(m[1]);
  } catch { /* ignore */ }
  return null;
}
function parseGroupCode(href: string): string | null {
  try {
    const u = new URL(href, 'https://x');
    const q = u.searchParams.get('joingroup'); if (q) return q;
    const m = u.pathname.match(/^\/g\/([^/?#]+)/); if (m) return decodeURIComponent(m[1]);
  } catch { /* ignore */ }
  return null;
}

// Fusionne deux listes de messages (dedoublonnees par id, la version la plus
// recente d'un meme message l'emporte) triees du plus ancien au plus recent.
function mergeMessageLists(a: Message[], b: Message[]): Message[] {
  const map = new Map<string, Message>();
  [...a, ...b].forEach((m) => {
    if (!m || !m.id) return;
    map.set(m.id, { ...(map.get(m.id) || {}), ...m } as Message);
  });
  const ts = (m: Message) => new Date(m.date || m.createdAt || 0).getTime();
  return Array.from(map.values()).sort((x, y) => ts(x) - ts(y) || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}

export default function App() {
  const { t } = useTranslation('app');

  // Custom State for Floating Premium Achievements Toasts
  const [unlockedToasts, setUnlockedToasts] = useState<any[]>([]);
  // Toasts simples (remplacent alert() natif) : voir showToast() dans utils/native.
  const [appToasts, setAppToasts] = useState<{ id: string; message: string }[]>([]);
  useEffect(() => {
    const push = (message: string) => {
      const id = `${Date.now()}_${Math.random()}`;
      setAppToasts((prev) => [...prev, { id, message }].slice(-3));
      window.setTimeout(() => setAppToasts((prev) => prev.filter((t) => t.id !== id)), TOAST_DURATION_MS);
    };
    const onToast = (e: Event) => push(String((e as CustomEvent<string>).detail ?? ''));
    window.addEventListener(TOAST_EVENT, onToast);
    // Tout alert() restant dans l'app s'affiche en toast, jamais en boite native.
    const nativeAlert = window.alert;
    window.alert = (msg?: unknown) => push(String(msg ?? ''));
    return () => { window.removeEventListener(TOAST_EVENT, onToast); window.alert = nativeAlert; };
  }, []);

  // Real-time notification toasts received through Socket.io
  const socketRef = useRef<Socket | null>(null);
  // Reflète isAuthenticated pour l'intercepteur 401 (évite la fausse alerte
  // « session expirée » pendant l'initialisation / hors session active).
  const isAuthenticatedRef = useRef<boolean>(false);

  // ----- Appels audio (WebRTC) -----
  const callManagerRef = useRef<CallManager | null>(null);
  const [callStatus, setCallStatus] = useState<CallStatus>('idle');
  const [callPeer, setCallPeer] = useState<CallPeer | null>(null);
  const [callRemoteStream, setCallRemoteStream] = useState<MediaStream | null>(null);

  // ----- Appels de GROUPE (mesh) -----
  const groupCallManagerRef = useRef<GroupCallManager | null>(null);
  const [groupCallId, setGroupCallId] = useState<string | null>(null);
  const [groupCallParticipants, setGroupCallParticipants] = useState<string[]>([]);
  const [groupCallInvite, setGroupCallInvite] = useState<{ groupId: string; from: string } | null>(null);

  // Présence en ligne (style WhatsApp) : IDs des utilisateurs réellement connectés.
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  // « En train d'écrire » : IDs des utilisateurs qui m'écrivent en ce moment.
  const [typingUserIds, setTypingUserIds] = useState<Set<string>>(new Set());
  const typingTimeoutsRef = useRef<Record<string, any>>({});
  // « En train d'écrire » dans un GROUPE : groupId → nom de l'auteur.
  const [groupTyping, setGroupTyping] = useState<Record<string, string>>({});
  const groupTypingTimeoutsRef = useRef<Record<string, any>>({});
  // « Enregistre un audio… » : indicateurs distincts du « écrit… ».
  const [recordingUserIds, setRecordingUserIds] = useState<Set<string>>(new Set());
  const recordingTimeoutsRef = useRef<Record<string, any>>({});
  const [groupRecording, setGroupRecording] = useState<Record<string, string>>({});
  const groupRecordingTimeoutsRef = useRef<Record<string, any>>({});
  // Accuses de lecture de GROUPE : groupId → (userId → horodatage du dernier lu).
  const [groupReads, setGroupReads] = useState<Record<string, Record<string, string>>>({});
  // Passe à true une fois le token restauré (natif) → évite d'ouvrir le socket
  // temps réel sans authentification au démarrage de l'app.
  const [tokenRestored, setTokenRestored] = useState(false);
  const [realtimeToasts, setRealtimeToasts] = useState<RealtimeNotificationToast[]>([]);

  // Notifications : chargées depuis l'API, mises en cache localStorage, enrichies via Socket.io.
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    try {
      // Versioning du cache : les notifications mises en cache AVANT l'ajout des
      // champs groupId/conversationId ne savent pas router le clic (un message de
      // groupe ouvrait alors un DM avec l'expediteur). On purge l'ancien cache une
      // fois pour forcer un re-chargement frais depuis le serveur.
      const NOTIF_CACHE_V = '2';
      if (localStorage.getItem('plume_notifications_v') !== NOTIF_CACHE_V) {
        localStorage.removeItem('plume_notifications');
        localStorage.setItem('plume_notifications_v', NOTIF_CACHE_V);
        return [];
      }
      return JSON.parse(localStorage.getItem('plume_notifications') || '[]');
    } catch {
      return [];
    }
  });

  const saveNotifications = (nextNotifications: AppNotification[]) => {
    setNotifications(nextNotifications);
    localStorage.setItem('plume_notifications', JSON.stringify(nextNotifications));
  };

  const createLocalNotification = (notificationData: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) => {
    if (!notificationData.targetUserId || notificationData.targetUserId === notificationData.actorId) return;

    const nextNotification: AppNotification = {
      ...notificationData,
      id: `notification_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      createdAt: new Date().toISOString(),
      read: false,
    };

    saveNotifications([nextNotification, ...notifications].slice(0, 120));
  };

  // Database collection states populated strictly from Express backend APIs
  const [allUsers, setAllUsers] = useState<User[]>([]);
  // Ref lue par les gestionnaires socket (identite d'un appelant entrant).
  const allUsersRef = useRef<User[]>([]);
  allUsersRef.current = allUsers;
  const [stories, setStories] = useState<Story[]>([]);
  const storiesRef = useRef<Story[]>(stories);
  storiesRef.current = stories;
  const [comments, setComments] = useState<Comment[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string>('');
  // Messages plus anciens disponibles cote serveur, par conversation / groupe.
  const [convHasMore, setConvHasMore] = useState<Record<string, boolean>>({});
  const [groupHasMore, setGroupHasMore] = useState<Record<string, boolean>>({});
  const visibleConversationIdRef = React.useRef('');
  const handleVisibleConversationChange = React.useCallback((id: string | null) => { visibleConversationIdRef.current = id || ''; }, []);
  const [serverFriendIds, setServerFriendIds] = useState<string[]>([]);

  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    try {
      const isLogged = localStorage.getItem('plume_is_logged_in') === 'true';
      if (isLogged) {
        const saved = localStorage.getItem('plume_current_user');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && parsed.id) return parsed;
        }
      }
    } catch (e) {
      console.error('[PLUME] Erreur de lecture de plume_current_user depuis localStorage:', e);
    }
    return null;
  });

  const [groups, setGroups] = useState<ReadingGroup[]>(() => {
    try {
      const saved = localStorage.getItem('plume_reading_groups');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    // Plus de groupes de démonstration : liste vide hors connexion.
    return [];
  });

  const [groupMessages, setGroupMessages] = useState<GroupMessage[]>(() => {
    try {
      const saved = localStorage.getItem('plume_group_messages');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    // Plus de messages de démonstration : liste vide hors connexion.
    return [];
  });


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
      setGroupMessages((prev) => mergeIncomingGroupMessage(prev, { ...msg, clientId: tempId }));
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

  const handleMarkNotificationsRead = (type?: AppNotification['type'] | AppNotification['type'][] | 'all') => {
    if (!currentUser) return;
    const matchesType = (t: AppNotification['type']) =>
      !type || type === 'all' ? true : Array.isArray(type) ? type.includes(t) : t === type;
    const nextNotifications = notifications.map((notification) => {
      if (notification.targetUserId !== currentUser.id) return notification;
      if (matchesType(notification.type)) {
        return { ...notification, read: true };
      }
      return notification;
    });

    saveNotifications(nextNotifications);

    if (isAuthenticated) {
      // Filtre par type : on n'envoie au serveur QUE les ids concernés (sinon
      // tout repassait « lu » au rechargement).
      const isAll = !type || type === 'all';
      const ids = isAll ? undefined : notifications
        .filter((n) => n.targetUserId === currentUser.id && !n.read && matchesType(n.type))
        .map((n) => n.id);
      if (ids && ids.length === 0) return;
      fetch(`/api/notifications/${currentUser.id}/read-all`, {
        method: 'PUT',
        headers: authHeaders(ids ? { 'Content-Type': 'application/json' } : {}),
        body: ids ? JSON.stringify({ ids }) : undefined,
      }).catch(() => {});
    }
  };

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('plume_is_logged_in') === 'true';
  });

  // Charge les groupes de lecture (persistés côté serveur) à l'authentification.
  useEffect(() => {
    if (isAuthenticated) fetchGroups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // L'authentification repose sur un cookie httpOnly (rechargement) + un token
  // gardé en mémoire et envoyé en en-tête pour la session active. Le token
  // n'est jamais écrit dans localStorage (atténuation XSS).
  const authHeaders = (extra: Record<string, string> = {}) => sharedAuthHeaders(extra);

  // Synchronisation serveur d'une action IDEMPOTENTE, tolérante au hors-ligne :
  // si le réseau est absent ou que la requête échoue, on met l'action en file
  // (offlineQueue) ; elle sera rejouée automatiquement au retour de la connexion.
  // `key` fusionne les intentions contraires (ex. like puis unlike du même récit).
  const mutateServer = (
    method: 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: any,
    key?: string,
  ) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      enqueueAction({ method, path, body, key });
      return;
    }
    fetch(path, {
      method,
      headers: authHeaders(body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined,
    })
      .then((res) => {
        // Erreur serveur passagère (5xx, 408, 429) : mise en file pour rejeu,
        // comme une coupure réseau, au lieu de perdre l'action optimiste.
        if (res.status >= 500 || res.status === 408 || res.status === 429) enqueueAction({ method, path, body, key });
      })
      .catch(() => enqueueAction({ method, path, body, key }));
  };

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


  const getLocalUserEdits = (): Record<string, Partial<User>> => {
    try {
      return JSON.parse(localStorage.getItem('plume_user_edits_by_id') || '{}');
    } catch {
      return {};
    }
  };

  const saveLocalUserEdit = (user: User) => {
    const edits = getLocalUserEdits();
    edits[user.id] = {
      ...(edits[user.id] || {}),
      ...user,
    };
    localStorage.setItem('plume_user_edits_by_id', JSON.stringify(edits));
    localStorage.setItem('plume_current_user', JSON.stringify(user));
  };

  const mergeLocalUserEdit = (user: User, isBackendUser: boolean = false): User => {
    const edits = getLocalUserEdits();
    const hasToken = localStorage.getItem('plume_is_logged_in') === 'true';
    const shouldSkipLocalMerge = hasToken && isBackendUser;

    if (shouldSkipLocalMerge) {
      const { followers, following, favoriteGenres, ...otherEdits } = edits[user.id] || {};
      return {
        ...user,
        ...otherEdits,
      };
    }

    return {
      ...user,
      ...(edits[user.id] || {}),
      followers: (edits[user.id]?.followers as string[] | undefined) || user.followers || [],
      following: (edits[user.id]?.following as string[] | undefined) || user.following || [],
      favoriteGenres: (edits[user.id]?.favoriteGenres as string[] | undefined) || user.favoriteGenres || [],
    };
  };

  // Applique les éditions locales aux comptes RÉELS du backend. (Les anciens
  // comptes de démonstration/testeurs ont été retirés : l'app n'affiche plus que
  // de vrais utilisateurs.)
  const ensureSimulatorAccounts = (backendUsers: User[]): User[] => {
    // On filtre toute entrée invalide (null/undefined/sans id) : un seul élément
    // corrompu ferait planter les rendus qui lisent `u.role` (écran noir).
    return (Array.isArray(backendUsers) ? backendUsers : [])
      .map(u => mergeLocalUserEdit(u, true))
      .filter((u: any): u is User => !!u && !!u.id);
  };

  const getLikedStoriesStorageKey = (userId: string) => `plume_liked_stories_${userId}`;
  const getFavoritesStorageKey = (userId: string) => `plume_favorites_${userId}`;

  // Listes de lecture : autrefois stockées sous des clés localStorage GLOBALES,
  // ce qui les faisait fuiter d'un compte à l'autre sur un même navigateur. On
  // les scope désormais par utilisateur, comme les favoris/likes.
  const getCurrentlyReadingStorageKey = (userId: string) => `plume_currently_reading_${userId}`;
  const getCompletedStorageKey = (userId: string) => `plume_completed_${userId}`;
  const getReadLaterStorageKey = (userId: string) => `plume_read_later_${userId}`;
  const getReadChaptersStorageKey = (userId: string) => `plume_read_chapters_${userId}`;
  const getLastReadProgressStorageKey = (userId: string) => `plume_last_read_progress_${userId}`;
  const getActiveInterlocutorStorageKey = (userId: string) => `plume_active_interlocutor_id_${userId}`;

  // Lit une valeur scopée par utilisateur. Si elle est absente mais qu'une
  // ancienne clé globale existe, on migre sa valeur vers la clé par utilisateur
  // puis on supprime la clé globale (évite toute fuite vers un autre compte).
  const readUserScopedValue = <T,>(perUserKey: string, legacyGlobalKey: string, fallback: T): T => {
    try {
      const scoped = localStorage.getItem(perUserKey);
      if (scoped !== null) return JSON.parse(scoped);
      const legacy = localStorage.getItem(legacyGlobalKey);
      if (legacy !== null) {
        localStorage.removeItem(legacyGlobalKey);
        return JSON.parse(legacy);
      }
    } catch (e) {
      console.error(e);
    }
    return fallback;
  };

  const STORY_LIKERS_STORAGE_KEY = 'plume_story_likers_by_story';
  const COMMENT_LIKERS_STORAGE_KEY = 'plume_comment_likers_by_comment';
  const STORY_FAVORITERS_STORAGE_KEY = 'plume_story_favoriters_by_story';
  const STORY_VIEWERS_STORAGE_KEY = 'plume_story_viewers_by_story';

  const readLikeMap = (storageKey: string): Record<string, string[]> => {
    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey) || '{}');
      if (!parsed || typeof parsed !== 'object') return {};

      return Object.entries(parsed).reduce<Record<string, string[]>>((acc, [itemId, userIds]) => {
        acc[itemId] = Array.isArray(userIds)
          ? Array.from(new Set(userIds.filter((id): id is string => typeof id === 'string')))
          : [];
        return acc;
      }, {});
    } catch {
      return {};
    }
  };

  const saveLikeMap = (storageKey: string, likeMap: Record<string, string[]>) => {
    localStorage.setItem(storageKey, JSON.stringify(likeMap));
  };

  const mergeLikeIds = (...lists: (string[] | undefined)[]) => {
    return Array.from(
      new Set(
        lists
          .flatMap((list) => Array.isArray(list) ? list : [])
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      )
    );
  };

  // Ne garde QUE les vrais identifiants d'utilisateurs : on jette les faux ids
  // « legacy_* » fabriques autrefois pour combler l'absence de liste cote serveur
  // (ils gonflaient le total et empechaient la fusion avec la liste reelle).
  const realIds = (ids?: string[]): string[] =>
    Array.isArray(ids) ? ids.filter((id) => typeof id === 'string' && !id.startsWith('legacy_')) : [];

  // Politique de fusion locale/serveur : la liste SERVEUR fait foi pour tous
  // les autres utilisateurs (un like retiré ailleurs redescend donc bien ici) ;
  // on n'y ajoute que l'action de l'UTILISATEUR COURANT si elle n'est pas
  // encore visible côté serveur (optimiste / file hors-ligne en attente). Et on
  // ne PERSISTE en local que sa propre appartenance — plus jamais la liste
  // entière, qui figeait les compteurs à leur maximum historique.
  const mergeWithOwnAction = (mapKey: string, itemId: string, serverIds: string[]): string[] => {
    const map = readLikeMap(mapKey);
    const mine = currentUser?.id && (map[itemId] || []).includes(currentUser.id) ? [currentUser.id] : [];
    const merged = mergeLikeIds(serverIds, mine);
    map[itemId] = currentUser?.id && merged.includes(currentUser.id) ? [currentUser.id] : [];
    saveLikeMap(mapKey, map);
    return merged;
  };

  const normalizeStoryLikesFromStorage = (story: Story): Story => {
    const likedBy = mergeWithOwnAction(STORY_LIKERS_STORAGE_KEY, story.id, realIds(story.likedBy));
    return {
      ...story,
      likedBy,
      likes: Math.max(likedBy.length, Array.isArray(story.likedBy) ? realIds(story.likedBy).length : (typeof story.likes === 'number' ? story.likes : 0)),
    };
  };

  const normalizeStoryFavoritesFromStorage = (story: Story): Story => {
    const favoritedBy = mergeWithOwnAction(STORY_FAVORITERS_STORAGE_KEY, story.id, realIds(story.favoritedBy));
    return {
      ...story,
      favoritedBy,
      favoritesCount: Math.max(favoritedBy.length, Array.isArray(story.favoritedBy) ? realIds(story.favoritedBy).length : (typeof story.favoritesCount === 'number' ? story.favoritesCount : 0)),
    };
  };

  const normalizeStoryViewsFromStorage = (story: Story): Story => {
    // Les vues n'ont pas de liste cote serveur (juste un entier agrege, source
    // de verite partagee). La marque locale sert uniquement a savoir si CET
    // utilisateur a deja ouvert la fiche (dedoublonnage de la vue optimiste).
    const viewedBy = mergeWithOwnAction(STORY_VIEWERS_STORAGE_KEY, story.id, realIds(story.viewedBy));
    return {
      ...story,
      viewedBy,
      views: Math.max(viewedBy.length, typeof story.views === 'number' ? story.views : 0),
    };
  };

  const normalizeCommentLikesFromStorage = (comment: Comment): Comment => {
    // Le serveur expose desormais la liste reelle des likers du commentaire
    // (comme pour les recits) : compte identique partout, et il peut REDESCENDRE
    // quand quelqu'un retire son like. Les faux ids « legacy_* » ne sont plus
    // ni fabriques ni conserves.
    const serverIds = realIds(comment.likedBy);
    const likedBy = mergeWithOwnAction(COMMENT_LIKERS_STORAGE_KEY, comment.id, serverIds);
    return {
      ...comment,
      likedBy,
      likes: Math.max(likedBy.length, Array.isArray(comment.likedBy) ? serverIds.length : (typeof comment.likes === 'number' ? comment.likes : 0)),
      likedByMe: currentUser ? likedBy.includes(currentUser.id) : false,
    };
  };


  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) return;
    // Sur natif (APK), l'auth socket repose UNIQUEMENT sur le token (pas de
    // cookie cross-origin). On attend donc que le token soit restauré avant
    // d'ouvrir le socket, sinon il se connecte sans token, est rejeté, et ne
    // se reconnecte jamais → ni présence, ni messages, ni abonnements en direct.
    if (Capacitor.isNativePlatform() && !getAuthToken()) return;

    const socket = io(API_BASE || window.location.origin, {
      transports: ['websocket', 'polling'],
      // Authentification via le token mémoire (handshake) et/ou le cookie
      // httpOnly envoyé automatiquement. Le serveur n'autorise que la room
      // correspondant à l'utilisateur authentifié.
      // Fonction : relue à chaque (re)connexion → un token renouvelé
      // (ex. « déconnecter tous les appareils ») est bien pris en compte.
      auth: (cb) => cb({ token: getAuthToken() || '' }),
      withCredentials: true,
    });

    socketRef.current = socket;
    // Token renouvelé : le serveur a coupé ce socket, on le rouvre avec le nouveau.
    const onTokenRenewed = () => { socket.disconnect(); socket.connect(); };
    window.addEventListener(AUTH_TOKEN_RENEWED_EVENT, onTokenRenewed);
    
    const joinRoom = () => {
      if (currentUser?.id) {
        socket.emit('join', currentUser.id);
      }
    };

    if (socket.connected) {
      joinRoom();
    }

    socket.on('connect', () => { joinRoom(); fetchConversationsList(); window.dispatchEvent(new Event('plume:reading-progress')); });

    socket.on('new_notification', (notification: any) => {
      const mapped = mapServerNotification(notification);
      setNotifications((prev) => {
        const next = [mapped, ...prev.filter((n) => n.id !== mapped.id)].slice(0, 120);
        localStorage.setItem('plume_notifications', JSON.stringify(next));
        return next;
      });

      // Catégorie d'alerte (réglages utilisateur « Notifications ») : si l'utilisateur
      // a coupé cette catégorie, on n'émet ni son, ni bannière, ni toast.
      const st = String(notification?.type || '').toUpperCase();
      const nd = (notification?.data && typeof notification.data === 'object') ? notification.data : {};
      const category: NotifCategory | null =
        st === 'MESSAGE' ? 'dms'
        : st === 'COMMENT' ? 'comments'
        : st === 'REPLY' ? 'replies'
        : st === 'FOLLOW' ? 'followers'
        : st === 'ACHIEVEMENT' ? 'achievements'
        : (st === 'NEW_CHAPTER' || st === 'CHAPTER') ? 'newChapters'
        : null;
      const categoryEnabled = category ? isNotifCategoryEnabled(category) : true;

      // Son + notification système selon le type. Les messages PRIVÉS sont déjà
      // sonorisés par « new_message » → on évite le doublon ici.
      let soundType: NotifType | null = null;
      if (st === 'MESSAGE') { if (nd.groupId) soundType = 'message'; }
      else soundType = 'reply';
      if (soundType && categoryEnabled) {
        playNotificationSound(soundType);
        showAppNotification(soundType, { title: mapped.title || 'PLUME', body: mapped.message || '', conversationId: nd.conversationId, groupId: nd.groupId });
      }

      if (!categoryEnabled) return; // catégorie désactivée → pas de toast non plus

      const toastId = mapped.id;
      const nextToast: RealtimeNotificationToast = {
        id: toastId,
        title: mapped.title || i18n.t('app:notification.newTitle'),
        message: mapped.message || i18n.t('app:notification.newMessage'),
        type: mapped.type,
      };

      setRealtimeToasts((prev) => [nextToast, ...prev].slice(0, 4));

      window.setTimeout(() => {
        setRealtimeToasts((prev) => prev.filter((toast) => toast.id !== toastId));
      }, 6000);
    });

    socket.on('conversation_created', (conversation: any) => {
      setConversations((prev) => {
        if (prev.some((c) => c.id === conversation.id)) return prev;
        return [{ ...conversation, messages: [] }, ...prev];
      });
    });

    // Demande de message acceptee/declinee (facon TikTok) : on met a jour
    // l'etat de la conversation pour ouvrir/fermer le composer en direct.
    socket.on('conversation_request_updated', ({ conversationId, requestStatus }: { conversationId: string; requestStatus: any }) => {
      setConversations((prev) => prev.map((c) =>
        c.id === conversationId
          ? { ...c, requestStatus, requestMessagesLeft: requestStatus === 'ACCEPTED' ? undefined : c.requestMessagesLeft }
          : c
      ));
    });

    socket.on('conversation_pin_updated', ({ conversationId, isPinned, pinnedAt }: { conversationId: string; isPinned: boolean; pinnedAt: string | null }) => {
      setConversations(previous => previous.map(conversation => conversation.id === conversationId ? { ...conversation, isPinned, pinnedAt } : conversation));
    });

    socket.on('new_message', (message: Message) => {
      // Keep the sender's other devices up to date too. The POST response merges
      // by ID, so it cannot add a second persisted copy of this message.
      if (message.senderId === (currentUser?.id || '')) {
        setConversations(previous => {
          if (!previous.some(conversation => conversation.id === message.conversationId)) { fetchConversationsList(); return previous; }
          return previous.map(conversation => conversation.id === message.conversationId ? {
            ...conversation, updatedAt: message.createdAt || message.date,
            messages: mergeMessageLists(conversation.messages, [{ ...message, date: message.createdAt || message.date }])
          } : conversation);
        });
        return;
      }

      // Accusé de distribution (2 plumes blanches côté expéditeur).
      socket.emit('message_ack', { messageId: message.id, senderId: message.senderId });

      const isCurrentActive = message.conversationId === visibleConversationIdRef.current;

      // Son + notification système (si onglet en arrière-plan) pour un nouveau
      // message reçu, sauf si on est déjà dans la conversation au premier plan.
      if (!(isCurrentActive && document.visibilityState === 'visible') && isNotifCategoryEnabled('dms')) {
        playNotificationSound('message');
        const senderName = message.sender?.username || message.senderName || i18n.t('system:inbox.newMessage');
        const preview = messagePreview(message);
        showAppNotification('message', { title: senderName, body: preview, conversationId: message.conversationId });
      }

      // Accusé de lecture UNIQUEMENT si l'app est réellement au premier plan :
      // conversation « active » en arrière-plan ≠ message lu (faux ✓✓ sinon).
      const isActuallyViewing = isCurrentActive && document.visibilityState === 'visible';
      if (isActuallyViewing) {
        // Mark as read immediately on the server
        fetch('/api/messages/read', {
          method: 'PUT',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ conversationId: message.conversationId })
        }).catch(e => console.error('[PLUME] Erreur marquage lu message temps réel :', e));
      }

      setConversations((prev) => {
        const convIndex = prev.findIndex((c) => c.id === message.conversationId);
        if (convIndex === -1) {
          fetchConversationsList();
          return prev;
        }
        const conv = prev[convIndex];
        if (conv.messages.some((m) => m.id === message.id)) return prev;

        const updatedConv = {
          ...conv,
          updatedAt: message.createdAt || new Date().toISOString(),
          messages: [...conv.messages, { ...message, isRead: isActuallyViewing, date: message.createdAt }],
          unreadCount: (conv.unreadCount || 0) + (isActuallyViewing ? 0 : 1)
        };

        const next = [...prev];
        next[convIndex] = updatedConv;
        return next.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      });
    });

    socket.on('messages_read', (payload: { conversationId: string; readerId: string }) => {
      setConversations((prev) => prev.map((c) => {
        if (c.id === payload.conversationId) {
          return {
            ...c,
            unreadCount: payload.readerId === (currentUser?.id || '') ? 0 : c.unreadCount,
            // Le lecteur a lu les messages des AUTRES : on les passe en « lu »
            // (plume violette) côté expéditeur. (Avant : mauvaise condition.)
            messages: c.messages.map((m) => m.senderId !== payload.readerId ? { ...m, isRead: true } : m)
          };
        }
        return c;
      }));
    });

    socket.on('message_delivered', ({ messageIds }: { messageIds: string[] }) => {
      if (!Array.isArray(messageIds) || !messageIds.length) return;
      const idSet = new Set(messageIds);
      setConversations((prev) => prev.map((c) => ({
        ...c,
        messages: c.messages.map((m) => idSet.has(m.id) ? { ...m, isDelivered: true } : m),
      })));
    });

    // Message modifié ou supprimé pour tout le monde (temps réel).
    socket.on('message_updated', (updated: Message) => {
      if (!updated?.id) return;
      if (updated.deletedForEveryone) fetchConversationsList();
      setConversations((prev) => prev.map((c) => ({
        ...c,
        messages: c.messages.map((m) => m.id === updated.id ? { ...m, ...updated, date: (updated as any).createdAt || m.date } : m.replyTo?.id === updated.id ? { ...m, replyTo: { ...m.replyTo, ...updated } } : m),
      })));
    });

    // Message de GROUPE modifié / supprimé pour tout le monde (temps réel).
    socket.on('group_message_updated', (updated: GroupMessage) => {
      if (!updated?.id) return;
      setGroupMessages((prev) => prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)));
    });

    // Sondage de groupe mis à jour (un membre a voté) : on relaie aux cartes de
    // sondage ouvertes via un event fenêtre (mise à jour en direct).
    socket.on('group_poll_updated', (payload: { messageId: string; tallies: number[]; total: number }) => {
      if (!payload?.messageId) return;
      window.dispatchEvent(new CustomEvent('plume:poll-updated', { detail: payload }));
    });

    // Accusé de lecture de groupe (un membre a lu jusqu'à un certain horaire).
    socket.on('group_read', ({ groupId, userId, at }: { groupId: string; userId: string; at: string }) => {
      setGroupReads((prev) => ({ ...prev, [groupId]: { ...(prev[groupId] || {}), [userId]: at } }));
      if (userId === currentUser?.id) setGroups(previous => previous.map(group => group.id === groupId ? { ...group, unreadCount: 0 } : group));
    });

    // Compteurs de récit (likes/favoris) en temps réel → la stat « Mentions »
    // du profil se met à jour sans rafraîchissement.
    socket.on('reading_progress_changed', () => window.dispatchEvent(new Event('plume:reading-progress')));
    socket.on('story_stats', ({ storyId, likes, favoritesCount }: { storyId: string; likes: number; favoritesCount: number }) => {
      setStories((prev) => prev.map((s) => s.id === storyId ? { ...s, likes, favoritesCount } : s));
    });

    socket.on('user_followed', () => {
      refreshUsersData();
    });

    socket.on('user_unfollowed', () => {
      refreshUsersData();
    });

    socket.on('conversation_deleted', ({ conversationId }: { conversationId: string }) => {
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      setActiveConversationId((prev) => (prev === conversationId ? '' : prev));
    });

    // Présence : liste initiale + mises à jour individuelles.
    socket.on('presence_list', (ids: string[]) => {
      setOnlineUserIds(new Set(Array.isArray(ids) ? ids : []));
    });
    socket.on('presence_update', ({ userId, online }: { userId: string; online: boolean }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        if (online) next.add(userId); else next.delete(userId);
        return next;
      });
    });

    // « En train d'écrire » : on ajoute l'expéditeur et on l'enlève
    // automatiquement après un court délai (sécurité si stop_typing se perd).
    const clearTyping = (senderId: string) => setTypingUserIds((prev) => {
      if (!prev.has(senderId)) return prev;
      const next = new Set(prev); next.delete(senderId); return next;
    });
    const clearRecording = (senderId: string) => setRecordingUserIds((prev) => {
      if (!prev.has(senderId)) return prev;
      const next = new Set(prev); next.delete(senderId); return next;
    });
    socket.on('typing', ({ senderId, kind }: { senderId: string; kind?: string }) => {
      if (!senderId) return;
      if (kind === 'voice') {
        setRecordingUserIds((prev) => prev.has(senderId) ? prev : new Set(prev).add(senderId));
        clearTimeout(recordingTimeoutsRef.current[senderId]);
        recordingTimeoutsRef.current[senderId] = setTimeout(() => clearRecording(senderId), 6000);
        return;
      }
      setTypingUserIds((prev) => prev.has(senderId) ? prev : new Set(prev).add(senderId));
      clearTimeout(typingTimeoutsRef.current[senderId]);
      typingTimeoutsRef.current[senderId] = setTimeout(() => clearTyping(senderId), 5000);
    });
    socket.on('stop_typing', ({ senderId, kind }: { senderId: string; kind?: string }) => {
      if (!senderId) return;
      if (kind === 'voice') { clearTimeout(recordingTimeoutsRef.current[senderId]); clearRecording(senderId); return; }
      clearTimeout(typingTimeoutsRef.current[senderId]);
      clearTyping(senderId);
    });

    // Quelqu'un vient de me bloquer / débloquer : on met à jour le verrou du
    // composer de la (des) conversation(s) concernée(s) en temps réel.
    socket.on('block_status', ({ userId, blocked }: { userId: string; blocked: boolean }) => {
      if (!userId) return;
      setConversations((prev) => prev.map((c) =>
        c.participants.some((p) => p.id === userId)
          ? { ...c, blockedByPartner: blocked }
          : c
      ));
    });

    socket.on('group_created', (group: ReadingGroup) => {
      if (!group || !group.id) return;
      setGroups((prev) => (prev.some((g) => g.id === group.id) ? prev.map((g) => (g.id === group.id ? { ...g, ...group } : g)) : [group, ...prev]));
    });

    socket.on('group_updated', (group: ReadingGroup) => {
      if (!group || !group.id) return;
      // Fusion défensive : le payload peut être PARTIEL (ex. renommage seul).
      // On ignore les clés explicitement undefined pour ne pas écraser les
      // champs locaux (roster, réglages…) avec du vide.
      setGroups((prev) => prev.map((g) => {
        if (g.id !== group.id) return g;
        const patch: Partial<ReadingGroup> = {};
        (Object.keys(group) as (keyof ReadingGroup)[]).forEach((k) => {
          if (group[k] !== undefined) (patch as any)[k] = group[k];
        });
        return { ...g, ...patch };
      }));
    });
    socket.on('group_removed', ({ groupId }: { groupId: string }) => {
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
    });
    socket.on('group_typing', ({ groupId, senderName, kind }: { groupId: string; senderName?: string; kind?: string }) => {
      if (!groupId) return;
      if (kind === 'voice') {
        setGroupRecording((prev) => ({ ...prev, [groupId]: senderName || i18n.t('app:notification.someone') }));
        clearTimeout(groupRecordingTimeoutsRef.current[groupId]);
        groupRecordingTimeoutsRef.current[groupId] = setTimeout(() => {
          setGroupRecording((prev) => { const n = { ...prev }; delete n[groupId]; return n; });
        }, 6000);
        return;
      }
      setGroupTyping((prev) => ({ ...prev, [groupId]: senderName || i18n.t('app:notification.someone') }));
      clearTimeout(groupTypingTimeoutsRef.current[groupId]);
      groupTypingTimeoutsRef.current[groupId] = setTimeout(() => {
        setGroupTyping((prev) => { const n = { ...prev }; delete n[groupId]; return n; });
      }, 5000);
    });
    socket.on('group_stop_typing', ({ groupId, kind }: { groupId: string; kind?: string }) => {
      if (!groupId) return;
      if (kind === 'voice') { clearTimeout(groupRecordingTimeoutsRef.current[groupId]); setGroupRecording((prev) => { const n = { ...prev }; delete n[groupId]; return n; }); return; }
      clearTimeout(groupTypingTimeoutsRef.current[groupId]);
      setGroupTyping((prev) => { const n = { ...prev }; delete n[groupId]; return n; });
    });

    socket.on('new_group_message', (msg: GroupMessage) => {
      // Notre propre message est deja affiche de facon optimiste (et remplace par
      // la reponse du POST) : on l'ignore ici pour eviter tout doublon transitoire.
      // Notre propre message (cet appareil OU un autre du meme compte) : fusion
      // par clientId avec le message optimiste -> visible partout, sans doublon.
      setGroupMessages((prev) => mergeIncomingGroupMessage(prev, msg));
      if (msg.senderId === (currentUser?.id || '')) {
        setGroups((prev) => prev.map((g) => (g.id === msg.groupId ? { ...g, lastMessage: msg.content, lastMessageDate: msg.date } : g)));
        return;
      }
      // Badge de non-lus : +1 sur le groupe (MessagesView le remet a zero des
      // que le groupe est ouvert, via onMarkGroupRead).
      setGroups((prev) => prev.map((g) => (g.id === msg.groupId ? { ...g, lastMessage: msg.content, lastMessageDate: msg.date, unreadCount: (g.unreadCount || 0) + 1 } : g)));
    });

    // Gestionnaire d'appels audio : relié au même socket (signalisation).
    callManagerRef.current = new CallManager(socket, {
      onStatus: (s) => { setCallStatus(s); if (s === 'idle') { setCallPeer(null); setCallRemoteStream(null); } },
      // Nom/avatar completes depuis nos donnees locales (jamais depuis le pair).
      onIncoming: (peer) => {
        const known = allUsersRef.current.find((u) => u.id === peer.id);
        setCallPeer(known ? { id: peer.id, name: peer.name ?? known.username, avatar: peer.avatar ?? known.avatar } : peer);
      },
      onRemoteStream: (stream) => setCallRemoteStream(stream),
      onError: (msg) => { setCallStatus('idle'); setCallPeer(null); setCallRemoteStream(null); alert(msg); },
    });

    // Appels de groupe (mesh).
    groupCallManagerRef.current = new GroupCallManager(socket, {
      onActive: (active) => setGroupCallId(active ? groupCallManagerRef.current?.currentGroupId ?? null : null),
      onParticipants: (ids) => setGroupCallParticipants(ids),
      onError: (msg) => { alert(msg); setGroupCallId(null); setGroupCallParticipants([]); },
    });
    socket.on('group_call:invite', ({ groupId, from }: { groupId: string; from: string }) => {
      // On ne propose de rejoindre que si on n'est pas déjà dans cet appel.
      if (groupCallManagerRef.current?.currentGroupId === groupId) return;
      setGroupCallInvite({ groupId, from });
    });

    return () => {
      socket.off('group_call:invite');
      socket.off('connect');
      socket.off('new_notification');
      socket.off('conversation_created');
      socket.off('conversation_request_updated');
      socket.off('conversation_pin_updated');
      socket.off('new_message');
      socket.off('messages_read');
      socket.off('user_followed');
      socket.off('user_unfollowed');
      socket.off('conversation_deleted');
      socket.off('presence_list');
      socket.off('presence_update');
      socket.off('typing');
      socket.off('stop_typing');
      socket.off('message_delivered');
      socket.off('message_updated');
      socket.off('story_stats');
      socket.off('reading_progress_changed');
      socket.off('block_status');
      socket.off('group_created');
      socket.off('group_updated');
      socket.off('group_removed');
      socket.off('group_typing');
      socket.off('group_stop_typing');
      socket.off('new_group_message');
      socket.off('group_message_updated');
      socket.off('group_read');
      socket.off('group_poll_updated');
      callManagerRef.current?.dispose();
      groupCallManagerRef.current?.dispose();
      groupCallManagerRef.current = null;
      callManagerRef.current = null;
      window.removeEventListener(AUTH_TOKEN_RENEWED_EVENT, onTokenRenewed);
      socket.disconnect();
      socketRef.current = null;
      // Annule les timers « en train d'ecrire » / d'enregistrement encore en
      // attente pour qu'ils ne declenchent pas un indicateur fantome apres
      // reconnexion.
      [typingTimeoutsRef, recordingTimeoutsRef, groupTypingTimeoutsRef, groupRecordingTimeoutsRef].forEach((ref) => {
        Object.values(ref.current || {}).forEach((t) => clearTimeout(t as any));
        ref.current = {};
      });
    };
  }, [isAuthenticated, currentUser?.id, tokenRestored]);

  // Démarre un appel audio sortant vers un utilisateur.
  const handleStartCall = React.useCallback((peer: { id: string; username?: string; avatar?: string }) => {
    if (!callManagerRef.current || !currentUser) { alert(t('errors.callUnavailable')); return; }
    if (callStatus !== 'idle') return;
    setCallPeer({ id: peer.id, name: peer.username, avatar: peer.avatar });
    callManagerRef.current.startCall(
      { id: peer.id, name: peer.username, avatar: peer.avatar },
      { id: currentUser.id, name: currentUser.username, avatar: currentUser.avatar },
    );
  }, [callStatus, currentUser]);

  // Appels de groupe : démarrer / rejoindre / quitter.
  const handleStartGroupCall = (groupId: string, memberIds: string[]) => {
    if (!groupCallManagerRef.current) { alert(t('errors.groupCallUnavailable')); return; }
    groupCallManagerRef.current.join(groupId, memberIds);
  };
  const acceptGroupCall = () => {
    if (!groupCallInvite || !groupCallManagerRef.current) return;
    const group = groups.find((g) => g.id === groupCallInvite.groupId);
    groupCallManagerRef.current.join(groupCallInvite.groupId, group?.members || []);
    setGroupCallInvite(null);
  };
  const leaveGroupCall = () => {
    groupCallManagerRef.current?.leave();
    setGroupCallId(null);
    setGroupCallParticipants([]);
  };

  // Sonnerie + vibration tant qu'un appel ENTRANT n'est pas pris/refusé (1:1 ou
  // groupe). S'arrête dès que l'appel est accepté, refusé ou terminé.
  useEffect(() => {
    const incoming = callStatus === 'incoming' || !!groupCallInvite;
    if (incoming) startRingtone();
    else stopRingtone();
    return () => stopRingtone();
  }, [callStatus, groupCallInvite]);

  // Détection hors-ligne : on prévient l'utilisateur quand le réseau tombe
  // (l'app reste utilisable en lecture grâce aux livres téléchargés + caches).
  const [isOffline, setIsOffline] = useState<boolean>(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  // Session expirée CONFIRMÉE (un 401 en cours d'usage, re-vérifié par une sonde
  // /api/auth/me) : bannière + reconnexion, au lieu d'échouer en silence.
  const [sessionExpired, setSessionExpired] = useState(false);
  const sessionProbeAtRef = useRef(0);

  // Réveil du serveur (plan gratuit Render : ~30-60 s de démarrage à froid).
  // Sans cet écran, la première visite semblait MORTE : rien ne se chargeait,
  // sans aucun message. On sonde /healthz ; s'il ne répond pas vite alors que
  // le réseau est là, on affiche un écran d'attente animé jusqu'au réveil.
  const [serverWaking, setServerWaking] = useState(false);
  const waitForServerAwake = async (): Promise<void> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return; // hors-ligne : autre bandeau
    // URL ABSOLUE en natif : /healthz n'est pas réécrit par l'intercepteur
    // (qui ne préfixe que /api) — sinon l'APK sonderait sa propre WebView.
    const healthUrl = `${API_BASE || ''}/healthz`;
    const probe = async (timeoutMs: number): Promise<boolean> => {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), timeoutMs);
        const res = await fetch(healthUrl, { signal: ctrl.signal, cache: 'no-store' });
        clearTimeout(t);
        return res.ok;
      } catch {
        return false;
      }
    };
    // Réponse rapide → serveur déjà éveillé, aucun écran.
    if (await probe(2500)) return;
    setServerWaking(true);
    // On re-sonde ~80 s max (réveil Render typique : 30-60 s). Au-delà, on rend
    // la main : l'app fonctionne avec ses données locales (livres téléchargés).
    for (let i = 0; i < 15; i++) {
      if (await probe(4000)) break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    setServerWaking(false);
  };
  const [pendingActions, setPendingActions] = useState<number>(() => queueLength());
  useEffect(() => {
    const goOnline = () => { setIsOffline(false); flushQueue(); };
    const goOffline = () => setIsOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    // Suit le nombre d'actions en attente (pour le bandeau) + rejeu au démarrage.
    const off = onQueueChange(setPendingActions);
    flushQueue();
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      off();
    };
  }, []);

  // Rejeu de la file dès que la session est prête (token disponible).
  // La file est liee au compte : seules ses actions sont conservees/rejouees.
  useEffect(() => {
    const ownerUserId = isAuthenticated && currentUser?.id ? currentUser.id : null;
    setQueueOwner(ownerUserId);
    if (ownerUserId) flushQueue();
  }, [isAuthenticated, currentUser?.id]);

  const [favorites, setFavorites] = useState<string[]>(() => {
    if (!currentUser?.id) return [];
    // Clé par utilisateur, avec migration de l'ancienne clé globale `plume_favorites`.
    return readUserScopedValue(getFavoritesStorageKey(currentUser.id), 'plume_favorites', []);
  });

  const [likedStories, setLikedStories] = useState<string[]>(() => {
    if (!currentUser?.id) return [];
    try {
      const saved = localStorage.getItem(getLikedStoriesStorageKey(currentUser.id));
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!currentUser?.id) return;
    try {
      const savedLikes = localStorage.getItem(getLikedStoriesStorageKey(currentUser.id));
      setLikedStories(savedLikes ? JSON.parse(savedLikes) : []);
    } catch (e) {
      console.error(e);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) return;
    setFavorites(readUserScopedValue<string[]>(getFavoritesStorageKey(currentUser.id), 'plume_favorites', []));
  }, [currentUser?.id]);

  const [currentlyReading, setCurrentlyReading] = useState<string[]>(() => {
    if (!currentUser?.id) return []; // Seeded first book
    return readUserScopedValue(getCurrentlyReadingStorageKey(currentUser.id), 'plume_currently_reading', []);
  });

  const [completedStories, setCompletedStories] = useState<string[]>(() => {
    if (!currentUser?.id) return [];
    return readUserScopedValue<string[]>(getCompletedStorageKey(currentUser.id), 'plume_completed', []);
  });

  const [readLater, setReadLater] = useState<string[]>(() => {
    if (!currentUser?.id) return [];
    return readUserScopedValue<string[]>(getReadLaterStorageKey(currentUser.id), 'plume_read_later', []);
  });

  const [readChapters, setReadChapters] = useState<string[]>(() => {
    if (!currentUser?.id) return [];
    return readUserScopedValue<string[]>(getReadChaptersStorageKey(currentUser.id), 'plume_read_chapters', []);
  });

  const [lastReadProgress, setLastReadProgress] = useState<{ storyId: string; chapterId: string } | null>(() => {
    if (!currentUser?.id) return null;
    return readUserScopedValue<{ storyId: string; chapterId: string } | null>(getLastReadProgressStorageKey(currentUser.id), 'plume_last_read_progress', null);
  });

  // UI state variables
  const [activeTab, setActiveTab] = useState<'home' | 'explore' | 'library' | 'write' | 'messages' | 'profile' | 'admin' | 'achievements'>('home');
  // Vrai quand une discussion est ouverte en plein ecran (mobile) → on masque
  // l'en-tete + la barre du bas de l'app (comme WhatsApp).
  const [chatFullscreen, setChatFullscreen] = useState(false);
  const [activeInterlocutorId, setActiveInterlocutorId] = useState<string>(() => {
    if (!currentUser?.id) return '';
    const scopedKey = getActiveInterlocutorStorageKey(currentUser.id);
    const scoped = localStorage.getItem(scopedKey);
    if (scoped !== null) return scoped;
    // Migration de l'ancienne clé globale (valeur brute, pas du JSON).
    const legacy = localStorage.getItem('plume_active_interlocutor_id');
    if (legacy !== null) {
      localStorage.removeItem('plume_active_interlocutor_id');
      return legacy;
    }
    return '';
  });

  // Recharge les listes de lecture propres à l'utilisateur lors d'un changement
  // de compte (connexion/déconnexion sur le même navigateur).
  useEffect(() => {
    if (!currentUser?.id) return;
    setCurrentlyReading(readUserScopedValue(getCurrentlyReadingStorageKey(currentUser.id), 'plume_currently_reading', []));
    setCompletedStories(readUserScopedValue<string[]>(getCompletedStorageKey(currentUser.id), 'plume_completed', []));
    setReadLater(readUserScopedValue<string[]>(getReadLaterStorageKey(currentUser.id), 'plume_read_later', []));
    setReadChapters(readUserScopedValue<string[]>(getReadChaptersStorageKey(currentUser.id), 'plume_read_chapters', []));
    setLastReadProgress(readUserScopedValue<{ storyId: string; chapterId: string } | null>(getLastReadProgressStorageKey(currentUser.id), 'plume_last_read_progress', null));
  }, [currentUser?.id]);

  const profileReturnTabRef = useRef<'messages' | null>(null);
  const handleOpenDiscussion = async (userId: string) => {
    if (!currentUser?.id || userId === currentUser.id) return;
    setSelectedStoryForReading(null); // Leave reading screen in order to view messages
    // On quitte le profil consulte : sinon il restait « ouvert » en arriere-plan
    // et le retour suivant y ramenait au lieu de quitter la messagerie.
    setViewedUser(null);
    profileReturnTabRef.current = null;
    setActiveTab('messages');

    // Look for an existing 1-to-1 conversation with this user
    const existing = conversations.find(c => {
      const pIds = c.participants.map(p => p.id);
      return pIds.length === 2 && pIds.includes(userId) && pIds.includes(currentUser.id);
    });

    if (existing) {
      setActiveConversationId(existing.id);
    } else {
      try {
        const newConv = await handleStartConversation([userId]);
        if (newConv) {
          setActiveConversationId(newConv.id);
        }
      } catch (err: any) {
        console.error('[CONVERSATION] Erreur démarrage discussion :', err);
        alert(t('errors.startConversation', { reason: err.message || t('errors.server') }));
      }
    }
  };

  const [activeFilter, setActiveFilter] = useState<{ type: string; value: string } | null>(null);
  const [selectedStoryForReading, setSelectedStoryForReading] = useState<Story | null>(null);
  // Fiche d'oeuvre (synopsis + sommaire) affichee avant d'entrer dans le texte.
  const [selectedStoryForDetail, setSelectedStoryForDetail] = useState<Story | null>(null);
  // Chapitre choisi depuis la fiche (prioritaire sur la reprise sauvegardee).
  const [startChapterIndex, setStartChapterIndex] = useState<number | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [viewedUser, setViewedUser] = useState<User | null>(null);

  // Refresh both profile snapshots when XP changes, without reopening the profile.
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        for (const id of new Set([viewedUser?.id, currentUser?.id].filter(Boolean))) {
          try {
            const response = await fetch(`/api/users/${encodeURIComponent(id!)}`, { headers: authHeaders() });
            if (!response.ok || disposed) continue;
            const fresh: User = await response.json();
            if (disposed) return;
            setViewedUser(prev => prev?.id === fresh.id ? { ...prev, ...fresh } : prev);
            setCurrentUser(prev => prev?.id === fresh.id ? { ...prev, ...fresh } : prev);
            setAllUsers(prev => prev.map(u => u.id === fresh.id ? { ...u, ...fresh } : u));
          } catch { /* retain last known profile while offline */ }
        }
      }, 300);
    };
    window.addEventListener('plume:reading-progress', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    const interval = activeTab === 'profile' ? setInterval(refresh, 15_000) : undefined;
    refresh();
    return () => {
      disposed = true; clearTimeout(timer); clearInterval(interval);
      window.removeEventListener('plume:reading-progress', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [viewedUser?.id, currentUser?.id, activeTab]);

  const closeViewedProfile = () => {
    setViewedUser(null);
    if (profileReturnTabRef.current) setActiveTab(profileReturnTabRef.current);
    profileReturnTabRef.current = null;
  };

  const handleViewUserProfile = (userId: string) => {
    const target = allUsers.find(u => u.id === userId) || (userId === currentUser?.id ? currentUser : null);
    if (target) {
      // Hydrate les stats serveur de cet utilisateur pour afficher ses VRAIS
      // succes (sinon getUserStats ne lit que le local et renvoie tout a zero).
      if ((target as any).stats) hydrateUserStats(target.id, (target as any).stats);
      // Profil ouvert depuis la messagerie : « retour » doit y ramener (et
      // rouvrir la conversation, toujours active), pas sur notre propre profil.
      profileReturnTabRef.current = activeTab === 'messages' ? 'messages' : null;
      setViewedUser(target);
      setSelectedStoryForReading(null); // Leave reading mode when switching to a profile
      setActiveTab('profile');
      return;
    }
    // Absent de l'annuaire local (liste bornee) : on le charge depuis le serveur.
    if (!userId || userId.startsWith('deleted_')) return;
    const returnTab = activeTab === 'messages' ? 'messages' : null;
    fetch(`/api/users/${encodeURIComponent(userId)}`, { headers: authHeaders() })
      .then(res => (res.ok ? res.json() : null))
      .then((u: User | null) => {
        if (!u || !u.id) return;
        setAllUsers(prev => (prev.some(x => x.id === u.id) ? prev : [...prev, u]));
        if ((u as any).stats) hydrateUserStats(u.id, (u as any).stats);
        profileReturnTabRef.current = returnTab;
        setViewedUser(u);
        setSelectedStoryForReading(null);
        setActiveTab('profile');
      })
      .catch(() => {});
  };

  // Ouvre l'élément pertinent depuis l'onglet Notifications.
  const handleOpenNotification = (n: AppNotification) => {
    if (!n) return;
    // Seule la notification ouverte passe en « lue » (pas tout le panneau).
    if (!n.read) {
      saveNotifications(notifications.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      if (isAuthenticated) {
        fetch(`/api/notifications/${encodeURIComponent(n.id)}/read`, { method: 'PUT', headers: authHeaders() }).catch(() => {});
      }
    }
    if (n.type === 'message') {
      // Message de GROUPE : on ouvre le bon groupe (avant, on ouvrait par erreur
      // un DM avec l'expediteur -> « conversation au hasard »).
      if (n.groupId) {
        setSelectedStoryForReading(null);
        setActiveConversationId('');
        setActiveTab('messages');
        // Double canal : l'evenement sert si MessagesView est deja monte ; la
        // cle sessionStorage est consommee a son montage (le setTimeout de
        // 60 ms ratait l'ouverture si le montage etait plus lent).
        try { sessionStorage.setItem('plume_pending_group', n.groupId); } catch { /* stockage indisponible */ }
        window.dispatchEvent(new CustomEvent('plume:open-group', { detail: { groupId: n.groupId } }));
        return;
      }
      // Message PRIVE : on ouvre la conversation EXACTE (par son id) si on l'a,
      // sinon on retombe sur une discussion avec l'expediteur.
      if (n.conversationId) { openChatFromPush(n.conversationId); return; }
      if (n.actorId) handleOpenDiscussion(n.actorId);
      return;
    }
    if (n.type === 'follow' || n.type === 'friend') {
      if (n.actorId) handleViewUserProfile(n.actorId);
      return;
    }
    // commentaire / like / favori : ouvrir le récit concerné, sinon le profil.
    if (n.storyId) {
      const story = stories.find(s => s.id === n.storyId);
      if (story) { handleSelectStoryForReading(story); return; }
    }
    if (n.actorId) handleViewUserProfile(n.actorId);
  };

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('plume_dark_mode');
    return saved ? JSON.parse(saved) : false; // Thème CLAIR par défaut (choix produit).
  });

  // Mode d'apparence (Paramètres › Apparence) : clair, sombre ou « système »
  // (suit prefers-color-scheme). darkMode reste l'état effectif appliqué.
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const m = localStorage.getItem('plume_theme_mode');
      if (m === 'light' || m === 'dark' || m === 'system') return m;
      return localStorage.getItem('plume_dark_mode') === 'true' ? 'dark' : 'light';
    } catch { return 'light'; }
  });
  useEffect(() => {
    try { localStorage.setItem('plume_theme_mode', themeMode); } catch { /* stockage indisponible */ }
    if (themeMode !== 'system') { setDarkMode(themeMode === 'dark'); return; }
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    setDarkMode(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setDarkMode(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [themeMode]);

  // Ouverture des Paramètres depuis n'importe où :
  // window.dispatchEvent(new CustomEvent('plume:open-settings', { detail: { section: 'privacy' } })).
  // (plume:navigate est géré par MainNavigation, pas ici.)
  const [openSettingsRequest, setOpenSettingsRequest] = useState<{ section: SettingsSectionId | null; nonce: number } | null>(null);
  useEffect(() => {
    const onOpenSettings = (e: Event) => {
      const raw = (e as CustomEvent<{ section?: unknown } | undefined>).detail?.section;
      const id = raw === 'security' ? 'privacy' : raw;
      const section = typeof id === 'string' && SETTINGS_SECTION_IDS.includes(id as SettingsSectionId) ? (id as SettingsSectionId) : null;
      setViewedUser(null);
      setSelectedStoryForReading(null);
      setSelectedStoryForDetail(null);
      setIsSidebarOpen(false);
      setActiveTab('profile');
      setOpenSettingsRequest({ section, nonce: Date.now() });
    };
    window.addEventListener('plume:open-settings', onOpenSettings);
    return () => window.removeEventListener('plume:open-settings', onOpenSettings);
  }, []);

  // Gestion du bouton retour physique Android (déclenché depuis utils/native).
  // On ferme l'élément ouvert le plus prioritaire ; si rien n'est ouvert, on
  // renvoie false pour laisser l'app se fermer.
  useEffect(() => {
    (window as any).__plumeHandleBack = (): boolean => {
      // 1. Donne D'ABORD la main aux surcouches montées (éditeur immersif,
      //    modals de WriteView…) via un événement annulable : celle qui est
      //    ouverte se ferme et consomme le retour. Sans ça, un retour physique
      //    en pleine écriture renvoyait à l'accueil (voire quittait l'app).
      const ev = new CustomEvent('plume-back', { cancelable: true });
      window.dispatchEvent(ev);
      if (ev.defaultPrevented) return true;
      // 2. Sinon, comportement global.
      if (isSidebarOpen) { setIsSidebarOpen(false); return true; }
      if (selectedStoryForReading) { setSelectedStoryForReading(null); setStartChapterIndex(null); return true; }
      if (selectedStoryForDetail) { setSelectedStoryForDetail(null); return true; }
      if (viewedUser) { closeViewedProfile(); return true; }
      // Conversation ouverte en plein écran : on revient à la LISTE des
      // messages (comme WhatsApp), pas à l'accueil.
      if (chatFullscreen) { setChatFullscreen(false); setActiveConversationId(''); return true; }
      if (activeTab !== 'home') { setActiveTab('home'); return true; }
      return false;
    };
    return () => { delete (window as any).__plumeHandleBack; };
    // Pas de tableau de dépendances : le handler est réinstallé à chaque rendu
    // pour toujours lire l'état courant (évite les closures périmées, ex. fiche
    // d'œuvre ouverte non vue → retour à l'accueil au lieu de fermer la fiche).
  });

  const refreshUsersData = async () => {
    try {
      // Envoi du token : le backend n'inclut les emails que pour un administrateur.
      const usersRes = await fetch('/api/users', { headers: authHeaders() });
      if (usersRes.ok) {
        const fetchedUsers = await usersRes.json();
        const mergedUsers = ensureSimulatorAccounts(fetchedUsers as User[]);
        setAllUsers(mergedUsers);
        
        const loggedIn = localStorage.getItem('plume_is_logged_in') === 'true';
        if (loggedIn) {
          // Le cookie httpOnly est envoyé automatiquement ; /auth/me confirme la session.
          const meRes = await fetch('/api/auth/me', { headers: authHeaders() });
          if (meRes.ok) {
            const me = mergeLocalUserEdit(await meRes.json(), true);
            if (me && me.id) {
              setCurrentUser(me);
              localStorage.setItem('plume_current_user', JSON.stringify(me));
              setIsAuthenticated(true);
              return me;
            }
            // Réponse inexploitable : on retombe sur l'utilisateur en cache si possible.
            const cached = mergedUsers.find((u: User) => u.id === currentUser?.id);
            if (cached) setCurrentUser(cached);
          } else if (meRes.status === 401) {
            setAuthToken(null);
            setIsAuthenticated(false);
          }
        } else {
          const savedCurrentUser = localStorage.getItem('plume_current_user');
          if (savedCurrentUser) {
            const parsed = JSON.parse(savedCurrentUser) as User;
            const freshUser = mergedUsers.find((u: User) => u.id === parsed.id);
            if (freshUser) setCurrentUser(freshUser);
          }
        }
      }
    } catch (err) {
      console.error('[PLUME] Erreur de rafraîchissement des utilisateurs', err);
    }
    return null;
  };

  // Hydrate les données PERSONNELLES du compte depuis le serveur (favoris,
  // notifications, état de lecture partagé, amis). Chaque bloc est isolé : un
  // échec réseau sur l'un n'empêche pas les autres. Appelée au DÉMARRAGE et à
  // la CONNEXION en cours de session (sans elle, un login sans redémarrage
  // gardait des données purement locales, divergentes entre app et PWA).
  const hydrateAccountData = async (me: User) => {
    const headers = authHeaders();
    const safe = async (fn: () => Promise<void>) => { try { await fn(); } catch { /* le local reste en place */ } };

    await Promise.all([
      safe(async () => {
        const notifRes = await fetch(`/api/notifications/${me.id}`, { headers });
        if (!notifRes.ok) return;
        const serverNotifs = await notifRes.json();
        const mapped = serverNotifs.map(mapServerNotification).slice(0, 120);
        setNotifications(mapped);
        localStorage.setItem('plume_notifications', JSON.stringify(mapped));
      }),
      safe(async () => {
        const favRes = await fetch('/api/me/favorites', { headers });
        if (!favRes.ok) return;
        const favStories = await favRes.json();
        const favIds = favStories.map((s: Story) => s.id);
        setFavorites(favIds);
        localStorage.setItem(getFavoritesStorageKey(me.id), JSON.stringify(favIds));
      }),
      safe(async () => {
        // Position de reprise (dernier chapitre OUVERT). NB : on ne marque PLUS
        // les chapitres « lus » depuis cet historique d'ouverture — c'était la
        // cause du « 100 % » qui réapparaissait après re-synchronisation.
        const histRes = await fetch('/api/me/history', { headers });
        if (!histRes.ok) return;
        const history = await histRes.json();
        const latest = history[0];
        if (latest?.storyId && latest?.chapterId) {
          setLastReadProgress({ storyId: latest.storyId, chapterId: latest.chapterId });
        }
      }),
      safe(async () => {
        // État de lecture PARTAGÉ entre appareils : listes + chapitres
        // réellement lus (défilés jusqu'au bout).
        const stateRes = await fetch('/api/me/reading-state', { headers });
        if (!stateRes.ok) return;
        const st = await stateRes.json();

        const applyList = (
          serverIds: string[],
          list: 'currently' | 'completed' | 'later',
          localIds: string[],
          setter: React.Dispatch<React.SetStateAction<string[]>>,
        ) => {
          // Migration douce : si le serveur ne connaît encore RIEN pour cette
          // liste alors que l'appareil a un historique local, on pousse le
          // local vers le serveur. Sinon le serveur fait foi (les retraits
          // effectués sur un autre appareil se propagent ici).
          if (serverIds.length === 0 && localIds.length > 0) {
            localIds.slice(0, 200).forEach((id) =>
              mutateServer('POST', '/api/me/reading-list', { storyId: id, list, active: true }, `rlist:${list}:${id}`));
            setter(localIds);
          } else {
            setter(serverIds);
          }
        };
        applyList(st.currentlyReading || [], 'currently', readUserScopedValue<string[]>(getCurrentlyReadingStorageKey(me.id), 'plume_currently_reading', []), setCurrentlyReading);
        applyList(st.completedStories || [], 'completed', readUserScopedValue<string[]>(getCompletedStorageKey(me.id), 'plume_completed', []), setCompletedStories);
        applyList(st.readLater || [], 'later', readUserScopedValue<string[]>(getReadLaterStorageKey(me.id), 'plume_read_later', []), setReadLater);
        // Récits commencés hors listes explicites : « En cours », comme dans la
        // Bibliothèque (sinon le profil affichait une étagère vide).
        const listed = new Set<string>([...(st.completedStories || []), ...(st.readLater || [])]);
        const startedIds = (st.started || []).filter((id: string) => !listed.has(id));
        if (startedIds.length) setCurrentlyReading(prev => Array.from(new Set([...prev, ...startedIds])));

        // Chapitres réellement lus : UNION serveur + local (un fait acquis ne se
        // « dé-lit » pas), et on pousse au serveur ceux qu'il ne connaît pas.
        const serverKeys: string[] = (st.fullyRead || []).map((r: any) => `${me.id}:${r.storyId}:${r.chapterId}`);
        const serverSet = new Set(serverKeys);
        const localKeys = readUserScopedValue<string[]>(getReadChaptersStorageKey(me.id), 'plume_read_chapters', []);
        localKeys
          .filter((key) => key.startsWith(`${me.id}:`) && !serverSet.has(key))
          .slice(0, 200)
          .forEach((key) => {
            const parts = key.split(':');
            const storyId = parts[1];
            const chapterId = parts[2];
            if (storyId && chapterId) mutateServer('POST', `/api/stories/${storyId}/chapters/${chapterId}/complete`, undefined, `chread:${chapterId}`);
          });
        setReadChapters(Array.from(new Set([...localKeys, ...serverKeys])));
      }),
      safe(async () => {
        const friendsRes = await fetch('/api/friends', { headers });
        if (!friendsRes.ok) return;
        const friendsUsers = await friendsRes.json();
        setServerFriendIds(friendsUsers.map((u: User) => u.id));
      }),
    ]);
  };

  // ── Chargement des récits : listes au format RÉSUMÉ, texte à la demande ──
  const lastRefreshRef = React.useRef<Partial<Record<RefreshResource, number>>>({});
  const initLoadedLoggedInRef = React.useRef(false);
  const refreshUserRef = React.useRef<string | null>(null);
  useEffect(() => { if (!currentUser?.id) refreshUserRef.current = null; }, [currentUser?.id]);

  const normalizeFetchedStory = (story: Story) => normalizeStoryViewsFromStorage(normalizeStoryFavoritesFromStorage(normalizeStoryLikesFromStorage(story)));

  const loadStoriesSummary = async () => {
    const res = await fetch('/api/stories?fields=summary', { headers: authHeaders() });
    if (!res.ok) return;
    const fetched: Story[] = await res.json();
    const next = fetched.map((st) => normalizeFetchedStory(normalizeSummaryStory(st)));
    setStories((prev) => mergeStoriesKeepingContent(prev, next));
  };

  // Récits de l'auteur connecté, texte complet (éditeurs, gestion d'œuvres).
  const loadMyStoriesFull = async () => {
    if (localStorage.getItem('plume_is_logged_in') !== 'true') return;
    const res = await fetch('/api/stories?mine=1', { headers: authHeaders() });
    if (!res.ok) return;
    const fetched: Story[] = await res.json();
    setStories((prev) => mergeFullStories(prev, fetched.map(normalizeFetchedStory)));
  };

  const loadComments = async () => {
    const res = await fetch('/api/comments', { headers: authHeaders() });
    if (!res.ok) return;
    const fetched: Comment[] = await res.json();
    setComments(fetched.map((comment) => normalizeCommentLikesFromStorage(comment)));
  };

  // Charge le texte des chapitres d'un récit (lecteur/éditeur). Hors ligne :
  // repli sur la copie téléchargée. Renvoie le récit complet, ou null.
  const ensureStoryContent = async (storyId: string): Promise<Story | null> => {
    const base = storiesRef.current.find((st) => st.id === storyId);
    if (base && hasStoryContent(base)) return base;
    try {
      const res = await fetch(`/api/stories/${encodeURIComponent(storyId)}/chapters`, { headers: authHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const chapters: Chapter[] = await res.json();
      setStories((prev) => prev.map((st) => (st.id === storyId && !hasStoryContent(st) ? applyChapterContent(st, chapters) : st)));
      const result = base ? applyChapterContent(base, chapters) : null;
      setSelectedStoryForReading((cur) => (cur?.id === storyId && !hasStoryContent(cur) ? applyChapterContent(cur, chapters) : cur));
      return result;
    } catch (e) {
      const offline = getDownloadedBook(storyId);
      if (offline) {
        setSelectedStoryForReading((cur) => (cur?.id === storyId && !hasStoryContent(cur) ? offline : cur));
        return offline;
      }
      console.error('[PLUME] Erreur de chargement du texte du récit :', e);
      return null;
    }
  };

  // Lecteur : le texte du récit ouvert est chargé à la demande.
  const [storyContentError, setStoryContentError] = useState<string | null>(null);
  const readingNeedsContent = !!selectedStoryForReading && !hasStoryContent(selectedStoryForReading);
  useEffect(() => {
    if (!selectedStoryForReading || hasStoryContent(selectedStoryForReading)) return;
    const id = selectedStoryForReading.id;
    setStoryContentError(null);
    ensureStoryContent(id).then((full) => { if (!full) setStoryContentError(id); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStoryForReading?.id, readingNeedsContent]);

  // Fetch initial data from Express API on first load
  useEffect(() => {
    const fetchApiData = async () => {
      // Ressources chargées ici : le rafraîchissement par onglet ne les
      // redemandera pas avant l'intervalle minimal.
      const startedLoggedIn = localStorage.getItem('plume_is_logged_in') === 'true';
      const t0 = Date.now();
      lastRefreshRef.current = startedLoggedIn
        ? { users: t0, account: t0, stories: t0, comments: t0, conversations: t0, groups: t0 }
        : { stories: t0 };
      initLoadedLoggedInRef.current = startedLoggedIn;
      try {
        // 0. Natif : réhydrate le token persistant avant tout appel authentifié
        //    (le cookie httpOnly n'existe pas hors web same-origin).
        await restoreAuthToken();
        // Le token mémoire est prêt → débloque la (re)connexion du socket temps
        // réel, qui sinon démarrerait sans token et resterait non authentifié.
        setTokenRestored(true);

        // 0bis. Serveur endormi (plan gratuit) ? On attend son réveil avec un
        // écran dédié plutôt que de laisser toutes les requêtes échouer en série.
        await waitForServerAwake();

        // 1. Fetch Users & Me — routes réservées aux membres : on ne les appelle
        // pas avant la connexion (sinon 401 inutiles sur l'écran de connexion).
        const loggedIn = localStorage.getItem('plume_is_logged_in') === 'true';
        const me = loggedIn ? await refreshUsersData() : null;

        if (loggedIn && me) {
          await hydrateAccountData(me);
        }

        // 2. Fetch Stories (format résumé : le texte est chargé à la demande)
        await loadStoriesSummary();

        if (!loggedIn) return;
        // 3. Fetch Comments
        await loadComments();

        // 4. Fetch Conversations & groupes
        fetchConversationsList();
        fetchGroups();
      } catch (err) {
        console.error('[PLUME] Erreur de chargement des données depuis l\'API backend, secours local activé.', err);
      }
    };
    fetchApiData();
  }, []);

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

  // Synchronizers to local storage for navigation preferences and session state
  useEffect(() => {
    // À la déconnexion (currentUser === null) on supprime la clé au lieu d'y
    // écrire la chaîne "null", qui réintroduisait un état incohérent au montage.
    if (currentUser) {
      localStorage.setItem('plume_current_user', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('plume_current_user');
    }
  }, [currentUser]);

  // Stickers persistés : on fusionne ceux du serveur dans le stockage local dès
  // que le profil est charge -> ils reviennent apres une reinstallation.
  useEffect(() => {
    mergeServerStickers(currentUser?.customStickers);
  }, [currentUser?.id, (currentUser?.customStickers || []).length]);

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
    localStorage.setItem('plume_is_logged_in', isAuthenticated ? 'true' : 'false');
    // Enregistre l'appareil pour les notifications push (natif uniquement).
    if (isAuthenticated) {
      initPushNotifications().catch(() => {});
      // PWA web : abonne aux Web Push si la permission est déjà accordée.
      ensureWebPush().catch(() => {});
    }
  }, [isAuthenticated]);

  // Badge de non-lus : titre d'onglet « (N) PLUME », pastille de favicon et
  // badge d'icône de la PWA installée — synchronisés en temps réel.
  // Meme normalisation que la liste (unreadMessages) : badge du bas et filtre
  // « Non lus » restent coherents meme si un compteur arrive mal forme.
  const unreadMessagesTotal = conversations.reduce((sum, c) => sum + unreadMessages(c), 0)
    + groups.reduce((sum, g) => sum + unreadMessages(g), 0);
  useEffect(() => { setUnreadBadge(unreadMessagesTotal); }, [unreadMessagesTotal]);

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

  // Lien profond de partage : `/r/<id>` (ou `?recit=`) ouvre directement le récit.
  // On attend que les récits soient chargés, puis on consomme une seule fois.
  // `deepLinkNonce` permet de re-declencher quand un lien arrive a chaud (App Link
  // ouvert alors que l'app tourne deja -> evenement Capacitor `appUrlOpen`).
  const [deepLinkNonce, setDeepLinkNonce] = useState(0);
  const deepLinkConsumedRef = React.useRef(false);
  useEffect(() => {
    if (deepLinkConsumedRef.current) return;
    if (!isAuthenticated || !currentUser || stories.length === 0) return;
    const recitId = parseRecitId(window.location.href);
    if (!recitId) return;
    deepLinkConsumedRef.current = true;
    const target = stories.find((s) => s.id === recitId);
    if (target) {
      setActiveTab('home');
      handleSelectStoryForReading(target);
    } else {
      // Récit absent des listes chargées : chargement unitaire, sinon message.
      fetch(`/api/stories/${encodeURIComponent(recitId)}`, { headers: authHeaders() })
        .then((res) => (res.ok ? res.json() : null))
        .then((story: Story | null) => {
          if (!story?.id) { alert(t('errors.storyNotFound')); return; }
          setActiveTab('home');
          handleSelectStoryForReading(normalizeFetchedStory(story));
        })
        .catch(() => alert(t('errors.storyNotFound')));
    }
    // Retire le paramètre de l'URL (évite de rouvrir au prochain rendu/refresh).
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('recit');
      if (/^\/r\//.test(url.pathname)) url.pathname = '/';
      window.history.replaceState({}, '', url.toString());
    } catch {
      /* history indisponible */
    }
  }, [isAuthenticated, currentUser, stories, deepLinkNonce]);

  // Lien profond d'invitation a un GROUPE : `?joingroup=<code>` -> rejoint (ou
  // depose une demande si l'approbation manuelle est active).
  const joinGroupConsumedRef = React.useRef(false);
  useEffect(() => {
    if (joinGroupConsumedRef.current) return;
    if (!isAuthenticated || !currentUser) return;
    const code = parseGroupCode(window.location.href);
    if (!code) return;
    joinGroupConsumedRef.current = true;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('joingroup');
      if (/^\/g\//.test(url.pathname)) url.pathname = '/';
      window.history.replaceState({}, '', url.toString());
    } catch { /* ignore */ }
    (async () => {
      try {
        const res = await fetch('/api/groups/join', {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ code }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { alert(data.error || t('groups.invalidInvite')); return; }
        if (data.status === 'pending') {
          alert(t('groups.joinRequested'));
        } else if (data.group) {
          setGroups((prev) => (prev.some((g) => g.id === data.group.id) ? prev.map((g) => g.id === data.group.id ? { ...g, ...data.group } : g) : [data.group, ...prev]));
          setActiveTab('messages');
        }
      } catch {
        alert(t('groups.joinFailed'));
      }
    })();
  }, [isAuthenticated, currentUser, deepLinkNonce]);

  // App Links Android / liens ouverts a CHAUD : Capacitor emet `appUrlOpen` quand
  // l'app est ouverte via un lien `https://.../r/<id>` ou `.../g/<code>`. On
  // reecrit l'URL interne puis on re-declenche les effets de deep-link ci-dessus.
  useEffect(() => {
    let remove: (() => void) | undefined;
    (async () => {
      try {
        const { App: CapApp } = await import('@capacitor/app');
        const sub = await CapApp.addListener('appUrlOpen', (data: { url: string }) => {
          if (!parseRecitId(data.url) && !parseGroupCode(data.url)) return;
          try {
            const u = new URL(data.url);
            window.history.replaceState({}, '', (u.pathname || '/') + (u.search || ''));
          } catch { /* ignore */ }
          deepLinkConsumedRef.current = false;
          joinGroupConsumedRef.current = false;
          setDeepLinkNonce((n) => n + 1);
        });
        remove = () => { try { sub.remove(); } catch { /* ignore */ } };
      } catch { /* plugin indisponible (web) */ }
    })();
    return () => { try { remove?.(); } catch { /* ignore */ } };
  }, []);

  // Rafraichit la liste d'amis (sert au « Nouveau message » qui ne propose que
  // les amis) a chaque ouverture de l'onglet Messages — sinon un ami ajoute en
  // cours de session n'apparaissait qu'apres un rechargement complet.
  useEffect(() => {
    if (activeTab !== 'messages' || !isAuthenticated) return;
    fetch('/api/friends', { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((list) => { if (Array.isArray(list)) setServerFriendIds(list.map((u: any) => u.id)); })
      .catch(() => {});
  }, [activeTab, isAuthenticated]);

  // Filet anti-blocage : session « connectée » mais profil absent (cache vidé,
  // /api/users en échec au démarrage…). On (re)charge le profil directement via
  // /auth/me, indépendamment du reste du bootstrap, et on tranche toujours :
  //   • profil valide → on entre dans l'app ;
  //   • session invalide (401) ou utilisateur inexistant → on déconnecte (AuthView) ;
  //   • erreur réseau (serveur froid/hors-ligne) → un seul réessai après 4 s, puis
  //     l'écran d'attente garde son bouton « Se reconnecter » manuel.
  // État de la récupération de profil (pour l'écran d'attente) + bouton Réessayer.
  const [profileRecoveryFailed, setProfileRecoveryFailed] = useState(false);
  const [recoveryNonce, setRecoveryNonce] = useState(0);
  useEffect(() => {
    if (!isAuthenticated || currentUser) { setProfileRecoveryFailed(false); return; }
    let cancelled = false;
    let retryTimer: any = null;
    setProfileRecoveryFailed(false);

    const logout = () => {
      setAuthToken(null);
      localStorage.removeItem('plume_is_logged_in');
      localStorage.removeItem('plume_current_user');
      setIsAuthenticated(false);
    };

    const loadProfile = async (attempt: number) => {
      try {
        await restoreAuthToken();
        const res = await fetch('/api/auth/me', { headers: authHeaders() });
        if (cancelled) return;
        if (res.ok) {
          const me = await res.json().catch(() => null);
          if (me && me.id) {
            setCurrentUser(me);
            localStorage.setItem('plume_current_user', JSON.stringify(me));
            return;
          }
          // 200 mais profil nul/incomplet → la session pointe vers un compte
          // inexistant : on déconnecte plutôt que de rester bloqué.
          logout();
          return;
        }
        if (res.status === 401 || res.status === 403) { logout(); return; }
        // Autre code (5xx, serveur froid) : on réessaie (jusqu'à ~45 s).
        if (attempt < 8) retryTimer = setTimeout(() => loadProfile(attempt + 1), 5000);
        else if (!cancelled) setProfileRecoveryFailed(true);
      } catch {
        // Réseau indisponible / serveur en cours de démarrage : on réessaie.
        if (attempt < 8 && !cancelled) retryTimer = setTimeout(() => loadProfile(attempt + 1), 5000);
        else if (!cancelled) setProfileRecoveryFailed(true);
      }
    };

    loadProfile(0);
    return () => { cancelled = true; if (retryTimer) clearTimeout(retryTimer); };
  }, [isAuthenticated, currentUser, recoveryNonce]);

  useEffect(() => {
    if (!currentUser?.id) return;
    localStorage.setItem(getFavoritesStorageKey(currentUser.id), JSON.stringify(favorites));
  }, [favorites, currentUser?.id]);

  useEffect(() => {
    try { localStorage.setItem('plume_reading_groups', JSON.stringify(groups)); } catch { /* quota / mode prive : on ignore */ }
  }, [groups]);

  useEffect(() => {
    // Les messages de groupe (stickers/notes vocales inclus) peuvent depasser le
    // quota localStorage (~5 Mo) : on borne au plus recent et on ignore l'echec
    // plutot que de planter sur un QuotaExceededError non capture.
    try {
      localStorage.setItem('plume_group_messages', JSON.stringify(groupMessages));
    } catch {
      try { localStorage.setItem('plume_group_messages', JSON.stringify(groupMessages.slice(-300))); } catch { /* on abandonne le cache */ }
    }
  }, [groupMessages]);

  useEffect(() => {
    if (!currentUser?.id) return;
    localStorage.setItem(getLikedStoriesStorageKey(currentUser.id), JSON.stringify(likedStories));
  }, [likedStories, currentUser?.id]);


  useEffect(() => {
    if (!currentUser?.id) return;
    localStorage.setItem(getCurrentlyReadingStorageKey(currentUser.id), JSON.stringify(currentlyReading));
  }, [currentlyReading, currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) return;
    localStorage.setItem(getCompletedStorageKey(currentUser.id), JSON.stringify(completedStories));
  }, [completedStories, currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) return;
    localStorage.setItem(getReadLaterStorageKey(currentUser.id), JSON.stringify(readLater));
  }, [readLater, currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) return;
    localStorage.setItem(getReadChaptersStorageKey(currentUser.id), JSON.stringify(readChapters));
  }, [readChapters, currentUser?.id]);
  const readChapterIds = useMemo(
    () => readChapters.map(key => key.includes(':') ? key.split(':').pop() || key : key),
    [readChapters],
  );

  useEffect(() => {
    if (!currentUser?.id) return;
    if (lastReadProgress) {
      localStorage.setItem(getLastReadProgressStorageKey(currentUser.id), JSON.stringify(lastReadProgress));
    }
  }, [lastReadProgress, currentUser?.id]);

  useEffect(() => {
    localStorage.setItem('plume_dark_mode', JSON.stringify(darkMode));
    // Apply body and html classes for clean background coloring matching light/dark modes
    if (darkMode) {
      document.documentElement.classList.add('dark');
      document.body.className = 'bg-[#14100D] text-white transition-colors duration-300';
    } else {
      document.documentElement.classList.remove('dark');
      document.body.className = 'bg-[#FFFFFF] text-[#1F2937] transition-colors duration-300';
    }
    // Aligne la barre d'etat native (icones) sur le theme.
    applyStatusBarTheme(darkMode);
  }, [darkMode]);

  // Handle lateral filter choices. Re-routes to the Explorer view and updates the filter criteria
  const handleFilterSelect = (type: 'genre' | 'category' | 'ambiance' | 'format' | 'language' | 'ranking', value: string) => {
    setActiveFilter({ type, value });
    setSelectedStoryForReading(null); // Leave reading screen
    setActiveTab('explore');
  };

  const handleClearFilter = () => {
    setActiveFilter(null);
  };

  // Toggle dark/light theme
  const handleToggleDarkMode = () => {
    setThemeMode(darkMode ? 'light' : 'dark');
  };

  // Update profile attributes (bio, preferences)
  const handleUpdateProfile = async (updatedFields: Partial<User>): Promise<boolean> => {
    if (!currentUser) return false;
    const originalCurrentUser = currentUser;
    const originalAllUsers = allUsers;

    let nextUser = { ...currentUser, ...updatedFields } as User;

    // La certification (isVerified) est calculée et persistée par le serveur
    // (rôle Auteur + accomplissements réels). On ne la devine plus côté client :
    // la réponse du PUT /api/users renvoie la valeur autoritative, appliquée plus bas.

    setCurrentUser(nextUser);
    saveLocalUserEdit(nextUser);
    setAllUsers(prev => {
      const exists = prev.some(u => u.id === currentUser!.id);
      return exists
        ? prev.map(u => u.id === currentUser!.id ? nextUser : u)
        : [...prev, nextUser];
    });

    if (updatedFields.role) {
      if (updatedFields.role === 'Lecteur' && (activeTab === 'write' || activeTab === 'admin')) {
        setActiveTab('home');
      } else if (updatedFields.role === 'Auteur' && activeTab === 'admin') {
        setActiveTab('write');
      }
    }

    if (!isAuthenticated) return true;

    // Sync profile modification to the backend server
    try {
      const res = await fetch(`/api/users/${currentUser.id}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(nextUser)
      });
      if (res.ok) {
        const syncedUser = await res.json();
        // Remove local edits to avoid stale override
        const edits = getLocalUserEdits();
        delete edits[currentUser.id];
        localStorage.setItem('plume_user_edits_by_id', JSON.stringify(edits));

        setCurrentUser(syncedUser);
        localStorage.setItem('plume_current_user', JSON.stringify(syncedUser));
        setAllUsers(prev => prev.map(u => u.id === syncedUser.id ? syncedUser : u));
        return true;
      }
      let errorMsg = t('errors.profileUpdate');
      try {
        const errData = await res.json();
        if (errData.error) errorMsg += ` (${errData.error})`;
      } catch {}
      alert(errorMsg);
      // Revert state ET l'édition locale persistée (sinon la modif ratée
      // réapparaît au prochain chargement via mergeLocalUserEdit).
      saveLocalUserEdit(originalCurrentUser);
      setCurrentUser(originalCurrentUser);
      setAllUsers(originalAllUsers);
      return false;
    } catch (e) {
      console.error('[PLUME] Erreur de mise à jour du profil backend :', e);
      alert(t('errors.profileSaveNetwork'));
      // Revert state ET l'édition locale persistée (sinon la modif ratée
      // réapparaît au prochain chargement via mergeLocalUserEdit).
      saveLocalUserEdit(originalCurrentUser);
      setCurrentUser(originalCurrentUser);
      setAllUsers(originalAllUsers);
      return false;
    }
  };

  // Fin d'inscription (compte Google) : type de compte (+ date de naissance).
  // Le choix initial passe par une route dediee qui ne consomme PAS le
  // changement de role unique ; le serveur refuse si l'inscription est finie.
  const handleCompleteSignup = async ({ birthDate, role }: WelcomeSubmit) => {
    if (!currentUser) return;
    if (!role) { await handleUpdateProfile({ birthDate } as Partial<User>); return; }
    const res = await fetch('/api/auth/complete-signup', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ initialRole: role, ...(birthDate ? { birthDate } : {}) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.user) throw new Error(data?.error || t('errors.profileSaveNetwork'));
    // Purge une eventuelle edition locale perimee (signupCompleted=false) qui
    // ferait reapparaitre la fenetre au prochain chargement.
    const edits = getLocalUserEdits();
    delete edits[currentUser.id];
    localStorage.setItem('plume_user_edits_by_id', JSON.stringify(edits));
    setCurrentUser(data.user);
    localStorage.setItem('plume_current_user', JSON.stringify(data.user));
    setAllUsers(prev => prev.map(u => u.id === data.user.id ? data.user : u));
  };

  // Method to increment stats and evaluate automatic certification dynamically
  // Persistance SERVEUR des statistiques de succes (debounce) : la progression
  // survit desormais au changement d'appareil / vidage de cache.
  const statsPushTimerRef = useRef<any>(null);
  const pushStatsToServer = React.useCallback((userId: string, stats: UserStats) => {
    if (statsPushTimerRef.current) clearTimeout(statsPushTimerRef.current);
    statsPushTimerRef.current = setTimeout(() => {
      fetch(`/api/users/${userId}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ stats }),
      }).catch(() => {});
    }, 1500);
  }, []);

  // A la connexion : on FUSIONNE les stats serveur avec le local (max par
  // compteur, aucune perte) et on repousse le merge vers le serveur.
  const statsHydratedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentUser?.id) return;
    if (statsHydratedRef.current === currentUser.id) return;
    statsHydratedRef.current = currentUser.id;
    const merged = hydrateUserStats(currentUser.id, (currentUser.stats as any) || null);
    pushStatsToServer(currentUser.id, merged);
  }, [currentUser?.id, currentUser?.stats, pushStatsToServer]);

  const handleUpdateAndVerifyUserStats = (updateFn: (stats: UserStats) => void) => {
    if (!currentUser || !currentUser.id) return;

    const oldStats = { ...getUserStats(currentUser.id, currentUser.role, currentUser.username) };
    
    // Get list of already unlocked IDs BEFORE update
    const prevAuthorUnlockedIds = generateAuthorAchievements(oldStats, currentUser.id).filter(a => a.isUnlocked).map(a => a.id);
    const prevReaderUnlockedIds = generateReaderAchievements(oldStats, currentUser.id).filter(a => a.isUnlocked).map(a => a.id);

    // Perform state updates
    const nextStats = getUserStats(currentUser.id, currentUser.role, currentUser.username);
    updateFn(nextStats);
    saveUserStats(currentUser.id, nextStats);
    pushStatsToServer(currentUser.id, nextStats);

    // Get list of unlocked achievements AFTER update
    const nextAuthorAchievements = generateAuthorAchievements(nextStats, currentUser.id);
    const nextReaderAchievements = generateReaderAchievements(nextStats, currentUser.id);

    // Detect newly unlocked
    const newlyUnlockedAuthor = nextAuthorAchievements.filter(a => a.isUnlocked && !prevAuthorUnlockedIds.includes(a.id));
    const newlyUnlockedReader = nextReaderAchievements.filter(a => a.isUnlocked && !prevReaderUnlockedIds.includes(a.id));

    // Queue toasts for each newly unlocked achievements
    const allNewlyUnlocked = [...newlyUnlockedAuthor, ...newlyUnlockedReader];
    if (allNewlyUnlocked.length > 0) {
      allNewlyUnlocked.forEach(ach => {
        const toastId = `${ach.id}_${Date.now()}_${Math.random()}`;
        const newToast = {
          id: toastId,
          title: ach.title,
          rarity: ach.rarity,
          category: ach.category === 'author' ? 'auteur' : 'lecteur',
          realDesc: ach.realDesc
        };
        setUnlockedToasts(prev => [...prev, newToast]);
        // Automatically hide toast after 5 seconds
        setTimeout(() => {
          setUnlockedToasts(prev => prev.filter(t => t.id !== toastId));
        }, 5000);
      });
    }

    // La certification est désormais décidée par le serveur (rôle Auteur +
    // accomplissements réels en base) et renvoyée via /api/auth/me et les réponses
    // d'écriture. Le client ne fabrique ni ne pousse plus isVerified : il se
    // contente de suivre les statistiques/trophées pour l'affichage.
  };

  // Follow author handler
  // Important : le backend peut répondre 401 sur les comptes simulateurs.
  // On sauvegarde donc aussi le suivi en local, par ID utilisateur, pour que
  // Lecteur / Auteur / Administrateur gardent chacun leurs suivis après refresh.
  const handleFollowAuthor = (authorId: string) => {
    if (currentUser?.id?.startsWith("user_") || authorId?.startsWith("user_")) {
      console.error("[PLUME ERROR] Un ID commence par 'user_' ou correspond à un compte de démonstration interdit.");
    }
    if (!currentUser?.id || !authorId || authorId === currentUser.id) return;

    if (isAuthenticated && localStorage.getItem('plume_is_logged_in') !== 'true') {
      alert(t('errors.followNeedsLogin'));
      setIsAuthenticated(false);
      setCurrentUser(null);
      return;
    }

    const author = allUsers.find((u) => u.id === authorId);
    if (!author) return;

    const originalCurrentUser = currentUser;
    const originalAllUsers = allUsers;

    const currentFollowing = currentUser.following || [];
    const authorFollowers = author.followers || [];

    const isCurrentlyFollowing =
      currentFollowing.includes(authorId) || authorFollowers.includes(currentUser.id);

    const nextFollowing = isCurrentlyFollowing
      ? currentFollowing.filter((id) => id !== authorId)
      : currentFollowing.includes(authorId)
        ? currentFollowing
        : [...currentFollowing, authorId];

    const nextFollowers = isCurrentlyFollowing
      ? authorFollowers.filter((id) => id !== currentUser.id)
      : authorFollowers.includes(currentUser.id)
        ? authorFollowers
        : [...authorFollowers, currentUser.id];

    const nextUser: User = {
      ...currentUser,
      following: nextFollowing,
    };

    const nextAuthor: User = {
      ...author,
      followers: nextFollowers,
    };

    const nextAllUsers = ensureSimulatorAccounts(allUsers).map((u) => {
      if (u.id === nextUser.id) return nextUser;
      if (u.id === nextAuthor.id) return nextAuthor;
      return u;
    });

    setCurrentUser(nextUser);
    setAllUsers(nextAllUsers);

    // If NOT authenticated, keep it local only
    if (!isAuthenticated) {
      saveLocalUserEdit(nextUser);
      saveLocalUserEdit(nextAuthor);
      
      if (!isCurrentlyFollowing) {
        createLocalNotification({
          type: 'follow',
          targetUserId: authorId,
          actorId: currentUser.id,
          actorName: currentUser.username,
          actorAvatar: currentUser.avatar,
          title: t('system:notifications.followTitle'),
          message: t('system:notifications.followMessage', { name: currentUser.username }),
        });
      }
      return;
    }

    // Hors-ligne : on garde le suivi optimiste et on met l'action en file
    // (rejouée au retour du réseau) plutôt que de l'annuler.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      enqueueAction({
        method: isCurrentlyFollowing ? 'DELETE' : 'POST',
        path: `/api/users/${authorId}/follow`,
        key: `follow:${authorId}`,
      });
      return;
    }

    // Authenticated: Sync with server!
    fetch(`/api/users/${authorId}/follow`, {
      method: isCurrentlyFollowing ? 'DELETE' : 'POST',
      headers: authHeaders(),
    })
    .then(async (res) => {
      if (res.ok) {
        const data = await res.json();
        if (data.currentUser && data.targetUser) {
          // Remove local edits to avoid overriding
          const edits = getLocalUserEdits();
          delete edits[currentUser.id];
          delete edits[authorId];
          localStorage.setItem('plume_user_edits_by_id', JSON.stringify(edits));

          setCurrentUser(data.currentUser);
          localStorage.setItem('plume_current_user', JSON.stringify(data.currentUser));
          setAllUsers(prev => prev.map(u => {
            if (u.id === data.currentUser.id) return data.currentUser;
            if (u.id === data.targetUser.id) return data.targetUser;
            return u;
          }));
        }
      } else {
        let errorMsg = isCurrentlyFollowing 
          ? t('errors.unfollowFailed')
          : t('errors.followFailed');
        try {
          const errData = await res.json();
          if (errData.error) errorMsg += ` (${errData.error})`;
        } catch {}
        alert(errorMsg);

        // Revert
        setCurrentUser(originalCurrentUser);
        setAllUsers(originalAllUsers);
      }
    })
    .catch((e) => {
      console.error('[PLUME] Erreur de suivi backend :', e);
      alert(t('errors.followNetwork'));
      // Revert
      setCurrentUser(originalCurrentUser);
      setAllUsers(originalAllUsers);
    });
  };

  // Bloquer / débloquer un utilisateur. Met à jour currentUser.blockedUsers de
  // façon optimiste puis synchronise avec le serveur (endpoints déjà existants).
  const handleBlockUser = async (targetId: string, block: boolean) => {
    if (!currentUser?.id || !targetId || targetId === currentUser.id) return false;
    const prevUser = currentUser;
    const prevAll = allUsers;
    const currentBlocked = currentUser.blockedUsers || [];
    const nextBlocked = block
      ? (currentBlocked.includes(targetId) ? currentBlocked : [...currentBlocked, targetId])
      : currentBlocked.filter((id) => id !== targetId);
    // Bloquer rompt aussi le lien d'abonnement dans les deux sens (comme le serveur).
    const nextFollowing = block ? (currentUser.following || []).filter((id) => id !== targetId) : (currentUser.following || []);
    const nextUser: User = { ...currentUser, blockedUsers: nextBlocked, following: nextFollowing };
    setCurrentUser(nextUser);
    setAllUsers((prev) => prev.map((u) => (u.id === nextUser.id ? nextUser : u)));
    try {
      const res = await fetch(`/api/users/${targetId}/block`, {
        method: block ? 'POST' : 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok && res.status !== 204 && res.status !== 201) throw new Error(`block ${res.status}`);
      return true;
    } catch (e) {
      console.error('[PLUME] Erreur (dé)blocage :', e);
      alert(t('errors.blockFailed'));
      setCurrentUser(prevUser);
      setAllUsers(prevAll);
      return false;
    }
  };

  // Add / remove a story from favorites. One user = one favorite per story.
  // Le compteur public favoritesCount est calculé à partir de favoritedBy.length.
  const handleToggleFavorite = (storyId: string) => {
    const targetStory = stories.find((story) => story.id === storyId) || selectedStoryForReading;

    if (!targetStory || targetStory.id !== storyId) return;

    const favoriteMap = readLikeMap(STORY_FAVORITERS_STORAGE_KEY);
    const initialFavoritedBy = mergeLikeIds(realIds(favoriteMap[storyId]), realIds(targetStory.favoritedBy));

    const hasFavorited = initialFavoritedBy.includes(currentUser.id);
    const nextFavoritedBy = hasFavorited
      ? initialFavoritedBy.filter((id) => id !== currentUser.id)
      : [...initialFavoritedBy, currentUser.id];

    // On ne persiste en local que SA propre appartenance (cf. mergeWithOwnAction).
    favoriteMap[storyId] = hasFavorited ? [] : [currentUser.id];
    saveLikeMap(STORY_FAVORITERS_STORAGE_KEY, favoriteMap);

    const nextFavorites = hasFavorited
      ? favorites.filter((id) => id !== storyId)
      : favorites.includes(storyId)
        ? favorites
        : [...favorites, storyId];

    setFavorites(nextFavorites);
    localStorage.setItem(getFavoritesStorageKey(currentUser.id), JSON.stringify(nextFavorites));

    if (!hasFavorited) {
      handleUpdateAndVerifyUserStats(st => {
        st.favoritesAdded = st.favoritesAdded + 1;
      });
    }

    let updatedStoryForSync: Story | null = null;

    setStories((prevStories) => {
      const nextStories = prevStories.map((story) => {
        if (story.id !== storyId) return story;

        updatedStoryForSync = {
          ...story,
          favoritedBy: nextFavoritedBy,
          favoritesCount: nextFavoritedBy.length,
        };

        return updatedStoryForSync;
      });

      return nextStories;
    });

    const selectedUpdatedStory =
      selectedStoryForReading?.id === storyId
        ? {
            ...selectedStoryForReading,
            favoritedBy: nextFavoritedBy,
            favoritesCount: nextFavoritedBy.length,
          }
        : selectedStoryForReading;

    setSelectedStoryForReading(selectedUpdatedStory);

    // Synchronisation serveur via la route dédiée (like/favorite) plus bas :
    // plus de PUT du récit complet depuis le compte d'un lecteur.

    if (!hasFavorited && targetStory.authorId !== currentUser.id && !isAuthenticated) {
      createLocalNotification({
        type: 'favorite',
        targetUserId: targetStory.authorId,
        actorId: currentUser.id,
        actorName: currentUser.username,
        actorAvatar: currentUser.avatar,
        storyId: targetStory.id,
        storyTitle: targetStory.title,
        title: t('system:notifications.favoriteTitle'),
        message: t('system:notifications.favoriteMessage', { name: currentUser.username, title: targetStory.title }),
      });
    }

    // Tolérant au hors-ligne : rejoué au retour du réseau (clé = fav:<story>).
    mutateServer(hasFavorited ? 'DELETE' : 'POST', `/api/stories/${storyId}/favorite`, undefined, `fav:${storyId}`);
  };

  // Like / unlike a story. One user = one like per story.
  // Les mentions du profil de l'auteur sont calculées à partir de story.likes.
  // Donc chaque like reçu sur un livre augmente automatiquement la section « Mentions ».
  const handleToggleStoryLike = (storyId: string) => {
    if (!currentUser) return;
    const targetStory = stories.find((story) => story.id === storyId) || selectedStoryForReading;

    if (!targetStory || targetStory.id !== storyId) return;

    // L'auteur peut aimer sa propre histoire (comme sur les réseaux sociaux).

    const likeMap = readLikeMap(STORY_LIKERS_STORAGE_KEY);
    const initialLikedBy = mergeLikeIds(realIds(likeMap[storyId]), realIds(targetStory.likedBy));

    const hasLiked = initialLikedBy.includes(currentUser.id);
    const nextLikedBy = hasLiked
      ? initialLikedBy.filter((id) => id !== currentUser.id)
      : [...initialLikedBy, currentUser.id];

    // On ne persiste en local que SA propre appartenance (cf. mergeWithOwnAction).
    likeMap[storyId] = hasLiked ? [] : [currentUser.id];
    saveLikeMap(STORY_LIKERS_STORAGE_KEY, likeMap);

    const nextLikedStories = hasLiked
      ? likedStories.filter((id) => id !== storyId)
      : likedStories.includes(storyId)
        ? likedStories
        : [...likedStories, storyId];

    setLikedStories(nextLikedStories);
    localStorage.setItem(getLikedStoriesStorageKey(currentUser.id), JSON.stringify(nextLikedStories));

    let updatedStoryForSync: Story | null = null;

    setStories((prevStories) => {
      const nextStories = prevStories.map((story) => {
        if (story.id !== storyId) return story;

        updatedStoryForSync = {
          ...story,
          likedBy: nextLikedBy,
          likes: nextLikedBy.length,
        };

        return updatedStoryForSync;
      });

      return nextStories;
    });

    const selectedUpdatedStory =
      selectedStoryForReading?.id === storyId
        ? {
            ...selectedStoryForReading,
            likedBy: nextLikedBy,
            likes: nextLikedBy.length,
          }
        : selectedStoryForReading;

    setSelectedStoryForReading(selectedUpdatedStory);

    // Synchronisation serveur via la route dédiée (like/favorite) plus bas :
    // plus de PUT du récit complet depuis le compte d'un lecteur.

    if (!hasLiked && !isAuthenticated) {
      createLocalNotification({
        type: 'like',
        targetUserId: targetStory.authorId,
        actorId: currentUser.id,
        actorName: currentUser.username,
        actorAvatar: currentUser.avatar,
        storyId: targetStory.id,
        storyTitle: targetStory.title,
        title: t('system:notifications.likeTitle'),
        message: t('system:notifications.likeMessage', { name: currentUser.username, title: targetStory.title }),
      });
    }

    // Tolérant au hors-ligne : rejoué au retour du réseau (clé = like:<story>).
    mutateServer(hasLiked ? 'DELETE' : 'POST', `/api/stories/${storyId}/like`, undefined, `like:${storyId}`);
  };

  // Listes de lecture : l'état local est mis à jour immédiatement (optimiste)
  // ET poussé au serveur (idempotent, rejoué hors-ligne) pour être IDENTIQUE
  // sur tous les appareils — app native comme PWA.
  const syncReadingList = (storyId: string, list: 'currently' | 'completed' | 'later', active: boolean) => {
    if (!isAuthenticated) return;
    mutateServer('POST', '/api/me/reading-list', { storyId, list, active }, `rlist:${list}:${storyId}`);
  };

  const handleSetLibraryStatus = (storyId: string, status: ReadingStatus) => {
    const update = (setter: React.Dispatch<React.SetStateAction<string[]>>, active: boolean) => setter(previous => active ? Array.from(new Set([...previous, storyId])) : previous.filter(id => id !== storyId));
    update(setCurrentlyReading, status === 'currently');
    update(setReadLater, status === 'later');
    update(setCompletedStories, status === 'completed');
    mutateServer('PUT', `/api/me/library/books/${encodeURIComponent(storyId)}/status`, { status }, `library-status:${storyId}`);
  };

  const handleToggleCurrentlyReading = (storyId: string) => {
    const active = !currentlyReading.includes(storyId);
    setCurrentlyReading(prev =>
      prev.includes(storyId) ? prev.filter(id => id !== storyId) : [...prev, storyId]
    );
    syncReadingList(storyId, 'currently', active);
  };

  const handleToggleCompletedStories = (storyId: string) => {
    const isAdding = !completedStories.includes(storyId);
    if (isAdding) {
      handleUpdateAndVerifyUserStats(st => {
        st.completedReadCycles = st.completedReadCycles + 1;
      });
    }
    setCompletedStories(prev =>
      prev.includes(storyId) ? prev.filter(id => id !== storyId) : [...prev, storyId]
    );
    syncReadingList(storyId, 'completed', isAdding);
  };

  const handleToggleReadLater = (storyId: string) => {
    const active = !readLater.includes(storyId);
    setReadLater(prev =>
      prev.includes(storyId) ? prev.filter(id => id !== storyId) : [...prev, storyId]
    );
    syncReadingList(storyId, 'later', active);
  };

  // À l'OUVERTURE d'un chapitre : on enregistre la session de lecture cote
  // SERVEUR (source de verite, identique sur l'app et la PWA). On n'incremente
  // PLUS les compteurs en local (c'etait la cause de l'ecart app/PWA : l'app
  // gonflait a chaque ouverture alors que le serveur ne compte qu'1 fois / 6 h).
  // On NE marque PAS non plus le chapitre comme « lu » ici (sinon un livre d'un
  // chapitre passait a 100 % des l'ouverture) — cf. handleChapterFullyRead.
  const handleMarkChapterRead = (storyId: string, chapterId: string) => {
    setLastReadProgress({ storyId, chapterId });
    if (isAuthenticated) {
      fetch(`/api/stories/${storyId}/read`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ chapterId }),
      }).catch(() => {});
    }
  };

  // Chapitre REELLEMENT lu (defilement jusqu'a la fin) : il compte alors dans la
  // progression (% = chapitres lus / total) et la statistique de succes. Idempotent.
  // Pousse aussi cote SERVEUR (table ChapterRead) : la progression est la meme
  // sur tous les appareils, et l'hydratation au demarrage la restaure.
  const handleChapterFullyRead = (storyId: string, chapterId: string) => {
    if (!currentUser) return;
    const readKey = `${currentUser.id}:${storyId}:${chapterId}`;
    if (readChapters.includes(readKey) || readChapters.includes(chapterId)) return;
    setReadChapters(prev => [...prev, readKey]);
    handleUpdateAndVerifyUserStats(st => { st.chaptersRead = st.chaptersRead + 1; });
    if (isAuthenticated) {
      mutateServer('POST', `/api/stories/${storyId}/chapters/${chapterId}/complete`, undefined, `chread:${chapterId}`);
    }
  };


  // Comments management
  const handleAddComment = (chapterId: string, content: string, paragraphIndex?: number | null) => {
    if (!selectedStoryForReading) return;

    const newComment: Comment = {
      id: `comment_${Date.now()}`,
      storyId: selectedStoryForReading.id,
      chapterId,
      userId: currentUser.id,
      username: currentUser.username,
      avatar: currentUser.avatar,
      content,
      paragraphIndex: paragraphIndex ?? null,
      date: new Date().toISOString(),
      likes: 0,
      replies: []
    };

    setComments(prev => [newComment, ...prev]);

    if (!isAuthenticated) createLocalNotification({
      type: 'comment',
      targetUserId: selectedStoryForReading.authorId,
      actorId: currentUser.id,
      actorName: currentUser.username,
      actorAvatar: currentUser.avatar,
      storyId: selectedStoryForReading.id,
      storyTitle: selectedStoryForReading.title,
      chapterId,
      commentId: newComment.id,
      title: t('system:notifications.commentTitle'),
      message: t('system:notifications.commentMessage', { name: currentUser.username, title: selectedStoryForReading.title, content: content.trim() }),
      excerpt: content.trim(),
    });

    // Sync serveur AVEC réconciliation : succès → on remplace le commentaire
    // optimiste par la version serveur (id réel, indispensable pour liker /
    // répondre / supprimer ensuite) ; échec → ROLLBACK (plus de commentaire
    // fantôme affiché alors qu'il n'existe nulle part).
    fetch('/api/comments', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(newComment)
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const serverComment = await res.json();
        if (serverComment && serverComment.id) {
          setComments(prev => prev.map(c => (c.id === newComment.id ? { ...c, ...serverComment } : c)));
        }
        // Statistique de succes incrementee APRES confirmation serveur : plus
        // de toast de trophee annule ni de +1/-1 envoyes au serveur.
        handleUpdateAndVerifyUserStats(st => { st.commentsPosted = st.commentsPosted + 1; });
      })
      .catch(e => {
        console.error('[PLUME] Erreur de création du commentaire sur le serveur :', e);
        setComments(prev => prev.filter(c => c.id !== newComment.id));
        alert(t('errors.commentFailed'));
      });
  };

  const handleLikeComment = (commentId: string) => {
    if (!currentUser) return;
    const likeMap = readLikeMap(COMMENT_LIKERS_STORAGE_KEY);
    const targetComment = comments.find((comment) => comment.id === commentId);

    if (!targetComment) return;

    const initialLikedBy = mergeLikeIds(realIds(likeMap[commentId]), realIds(targetComment.likedBy));

    const hasLiked = initialLikedBy.includes(currentUser.id);
    const nextLikedBy = hasLiked
      ? initialLikedBy.filter((id) => id !== currentUser.id)
      : [...initialLikedBy, currentUser.id];

    // On ne persiste en local que SA propre appartenance (cf. mergeWithOwnAction).
    likeMap[commentId] = hasLiked ? [] : [currentUser.id];
    saveLikeMap(COMMENT_LIKERS_STORAGE_KEY, likeMap);

    const likedCommentsKey = `plume_liked_comments_${currentUser.id}`;
    let savedLikedComments: string[] = [];
    try {
      savedLikedComments = JSON.parse(localStorage.getItem(likedCommentsKey) || '[]');
    } catch {
      savedLikedComments = [];
    }

    const nextLikedComments = hasLiked
      ? savedLikedComments.filter((id) => id !== commentId)
      : savedLikedComments.includes(commentId)
        ? savedLikedComments
        : [...savedLikedComments, commentId];

    localStorage.setItem(likedCommentsKey, JSON.stringify(nextLikedComments));

    setComments((prevComments) => {
      const nextComments = prevComments.map((comment) => {
        if (comment.id !== commentId) return comment;

        return {
          ...comment,
          likedBy: nextLikedBy,
          likes: nextLikedBy.length,
          likedByMe: !hasLiked,
        };
      });

      return nextComments;
    });

    // Tolérant au hors-ligne : rejoué au retour du réseau (clé = clike:<id>).
    // NB : la route serveur est un PUT avec { likedByMe } — l'ancien POST/DELETE
    // tombait en 404 silencieux et le like n'était JAMAIS persisté.
    mutateServer('PUT', `/api/comments/${commentId}/like`, { likedByMe: !hasLiked }, `clike:${commentId}`);
  };

  const handleAddReply = (commentId: string, content: string) => {
    const newReply = {
      id: `reply_${Date.now()}`,
      userId: currentUser.id,
      username: currentUser.username,
      avatar: currentUser.avatar,
      content,
      date: new Date().toISOString()
    };

    setComments(prev => prev.map(c => {
      if (c.id === commentId) {
        return {
          ...c,
          replies: [...c.replies, newReply]
        };
      }
      return c;
    }));

    // Sync serveur avec réconciliation (id réel) et ROLLBACK en cas d'échec.
    fetch(`/api/comments/${commentId}/replies`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(newReply)
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const serverReply = await res.json();
        if (serverReply && serverReply.id) {
          setComments(prev => prev.map(c => (c.id === commentId
            ? { ...c, replies: c.replies.map(r => (r.id === newReply.id ? { ...r, ...serverReply } : r)) }
            : c)));
        }
      })
      .catch(e => {
        console.error('[PLUME] Erreur d’ajout de la réponse sur le serveur :', e);
        setComments(prev => prev.map(c => (c.id === commentId
          ? { ...c, replies: c.replies.filter(r => r.id !== newReply.id) }
          : c)));
        alert(t('errors.replyFailed'));
      });
  };

  const handleDeleteComment = (commentId: string) => {
    // Suppression optimiste AVEC restauration si le serveur refuse : le
    // commentaire ne disparaît plus « pour de faux » (il serait revenu au
    // prochain rechargement).
    const removed = comments.find(c => c.id === commentId);
    setComments(prev => prev.filter(c => c.id !== commentId));

    fetch(`/api/comments/${commentId}`, { method: 'DELETE', headers: authHeaders() })
      .then((res) => {
        if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
      })
      .catch(e => {
        console.error('[PLUME] Erreur de suppression commentaire backend :', e);
        if (removed) setComments(prev => [removed, ...prev]);
        alert(t('errors.commentDeleteFailed'));
      });
  };

  // Stories creations (for Authors)
  // Recharge l'utilisateur courant depuis le serveur, source de vérité du badge
  // de certification (recalculé côté serveur après les actions d'écriture). On ne
  // synchronise que isVerified pour ne pas écraser d'éventuelles éditions locales.
  const refreshCurrentUser = async () => {
    try {
      const res = await fetch('/api/auth/me', { headers: authHeaders() });
      if (!res.ok) return;
      const me = await res.json();
      setCurrentUser(prev => (prev ? { ...prev, isVerified: me.isVerified } : prev));
      setAllUsers(prev => prev.map(u => (u.id === me.id ? { ...u, isVerified: me.isVerified } : u)));
      setStories(prev => prev.map(s => (s.authorId === me.id ? { ...s, authorVerified: me.isVerified } : s)));
    } catch (e) {
      console.error('[PLUME] Erreur de rafraîchissement du profil :', e);
    }
  };

  // Rafraîchissement global (tirer vers le bas) : recharge comptes, récits,
  // commentaires, conversations et notifications depuis le serveur.
  const handleGlobalRefresh = React.useCallback(async () => {
    try {
      await Promise.all([
        refreshUsersData(),
        fetchConversationsList(),
        fetchGroups(),
        loadStoriesSummary().then(() => loadMyStoriesFull()),
        loadComments(),
        // Données personnelles du compte (notifications, favoris, listes de
        // lecture, progression, amis) : même hydratation qu'au démarrage.
        (async () => {
          if (!currentUser?.id) return;
          await hydrateAccountData(currentUser);
        })(),
      ]);
    } catch (e) {
      console.error('[PLUME] Erreur de rafraîchissement global :', e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  // Rafraichissement CIBLE : chaque onglet ne recharge que SES donnees, avec
  // un delai minimal par ressource (RESOURCE_MIN_INTERVAL_MS). Le temps reel
  // (Socket.io) met l'etat a jour entre deux rafraichissements.
  const refreshersRef = React.useRef<Record<RefreshResource, () => unknown>>({} as Record<RefreshResource, () => unknown>);
  refreshersRef.current = {
    users: () => refreshUsersData(),
    account: () => (currentUser ? hydrateAccountData(currentUser) : undefined),
    stories: () => loadStoriesSummary(),
    mine: () => loadMyStoriesFull(),
    comments: () => loadComments(),
    conversations: () => fetchConversationsList(),
    groups: () => fetchGroups(),
  };
  const runRefresh = React.useCallback((wanted: RefreshResource[]) => {
    const now = Date.now();
    const due = dueResources(wanted, lastRefreshRef.current, now);
    if (!due.length) return;
    lastRefreshRef.current = { ...lastRefreshRef.current, ...Object.fromEntries(due.map((r) => [r, now])) };
    // `mine` apres `stories` : la liste resume ne doit pas ecraser le texte complet.
    const ordered = due.includes('mine') && due.includes('stories') ? due.filter((r) => r !== 'mine') : due;
    ordered.forEach((r) => {
      const p = Promise.resolve(refreshersRef.current[r]?.());
      if (r === 'stories' && due.includes('mine')) p.then(() => refreshersRef.current.mine());
      p.catch((e) => console.error(`[PLUME] Erreur de rafraichissement (${r}) :`, e));
    });
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) return;
    if (refreshUserRef.current !== currentUser.id) {
      // Nouvel utilisateur (connexion) : tout recharger, sauf ce que le
      // chargement initial vient de faire pour CE compte.
      const keep = refreshUserRef.current === null && initLoadedLoggedInRef.current;
      if (!keep) lastRefreshRef.current = {};
      initLoadedLoggedInRef.current = false;
      refreshUserRef.current = currentUser.id;
      runRefresh(ALL_RESOURCES);
      return;
    }
    runRefresh(resourcesForTab(activeTab));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, isAuthenticated, currentUser?.id]);

  // Retour au premier plan (web : visibilitychange ; natif : appStateChange).
  const activeTabRef = React.useRef(activeTab);
  activeTabRef.current = activeTab;
  useEffect(() => {
    const onForeground = () => {
      if (!isAuthenticatedRef.current || !refreshUserRef.current) return;
      runRefresh([...resourcesForTab(activeTabRef.current), 'conversations', 'groups', 'account']);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') onForeground(); };
    document.addEventListener('visibilitychange', onVisible);
    let removeNative: (() => void) | undefined;
    let cancelled = false;
    if (Capacitor.isNativePlatform()) {
      import('@capacitor/app').then(({ App: CapApp }) => CapApp.addListener('appStateChange', ({ isActive }) => { if (isActive) onForeground(); }))
        .then((sub) => { if (cancelled) sub.remove(); else removeNative = () => { sub.remove(); }; })
        .catch(() => { /* plugin indisponible */ });
    }
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      removeNative?.();
    };
  }, [runRefresh]);

  // Écritures auteur : une réponse HTTP en erreur (400/403/500) doit être
  // traitée comme un échec — on annule l'état optimiste et on prévient.
  const fetchOrThrow = async (url: string, init: RequestInit): Promise<Response> => {
    const res = await fetch(url, init);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  };
  const reportAuthorWriteFailure = (context: string, error: unknown, rollback: () => void) => {
    console.error(`[PLUME] ${context} :`, error);
    rollback();
    alert(t('errors.authorWriteFailed'));
  };

  const handleCreateStory = (storyData: Partial<Story>) => {
    // Increment stats for achievements
    handleUpdateAndVerifyUserStats(st => {
      st.storiesCreated = st.storiesCreated + 1;
    });

    const newStory: Story = {
      id: storyData.id || `story_${Date.now()}`,
      title: storyData.title || 'Untitled',
      description: storyData.description || '',
      authorId: currentUser.id,
      authorName: currentUser.username,
      authorAvatar: currentUser.avatar,
      authorVerified: currentUser.isVerified,
      cover: storyData.cover || generateCoverDataUri(storyData.title || 'PLUME'),
      genre: storyData.genre || 'Science-Fiction',
      genres: (Array.isArray(storyData.genres) && storyData.genres.length ? storyData.genres : (storyData.genre ? [storyData.genre] : [])),
      category: storyData.category || 'Roman',
      ambiance: storyData.ambiance || 'Mystérieux',
      format: storyData.format || 'Roman Fleuve',
      language: storyData.language || 'Français',
      chapters: [],
      likes: 0,
      likedBy: [],
      favoritesCount: 0,
      favoritedBy: [],
      tags: storyData.tags || [],
      status: 'Brouillon',
      publishDate: new Date().toISOString().split('T')[0],
      views: 0,
      viewedBy: [],
      reads: 0,
      rating: 0,
      isFlagged: false,
      ageRating: storyData.ageRating || 'all',
      structure: storyData.structure === 'tomes' ? 'tomes' : 'chapters',
      tomes: [],
    };

    setStories(prev => [newStory, ...prev]);

    // Send new story to the backend server. On RENVOIE la promesse : le mode
    // « tomes » attend la confirmation serveur avant d'ouvrir l'atelier (sinon
    // créer un tome dans la foulée tombait en 404, l'œuvre n'existant pas encore).
    return fetchOrThrow('/api/stories', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(newStory)
    }).then(() => { refreshCurrentUser(); }).catch(e => reportAuthorWriteFailure(
      'Erreur de création de récit sur le serveur', e,
      () => setStories(prev => prev.filter(st => st.id !== newStory.id)),
    ));
  };

  const handleUpdateStory = (storyId: string, updatedStory: Partial<Story>) => {
    const oldStory = stories.find(s => s.id === storyId);
    if (oldStory) {
      const nextStoryObj = { ...oldStory, ...updatedStory };
      setStories(prev => prev.map(s => s.id === storyId ? nextStoryObj : s));
      const wasReading = selectedStoryForReading?.id === storyId;
      if (wasReading) setSelectedStoryForReading(nextStoryObj);

      // Sync updated story to backend database
      fetchOrThrow(`/api/stories/${storyId}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(nextStoryObj)
      }).then(() => refreshCurrentUser()).catch(e => reportAuthorWriteFailure(
        'Erreur de mise à jour du récit sur le serveur', e,
        () => {
          setStories(prev => prev.map(s => s.id === storyId ? oldStory : s));
          if (wasReading) setSelectedStoryForReading(cur => (cur?.id === storyId ? oldStory : cur));
        },
      ));
    }
  };

  // Chapter integrations under stories
  const handleAddChapter = (storyId: string, chapterData: Partial<Chapter>): Chapter => {
    // Increment author stats for achievements
    const wordCount = (chapterData.content || '').split(/\s+/).filter(Boolean).length;
    handleUpdateAndVerifyUserStats(st => {
      st.chaptersPublished = st.chaptersPublished + 1;
      st.wordsWritten = st.wordsWritten + wordCount;
    });

    // Ordre croissant fiable : on se base sur le nombre de chapitres existants
    // (le serveur conserve l'id et l'ordre fournis par le client).
    const existingStory = stories.find(s => s.id === storyId);
    const nextOrder = (existingStory?.chapters?.length || 0) + 1;

    const newChapter: Chapter = {
      id: `chapter_${Date.now()}`,
      title: chapterData.title || `Chapitre ${nextOrder}`,
      content: chapterData.content || '',
      publishDate: new Date().toISOString(),
      // Le statut de publication est piloté par l'éditeur (brouillon possible),
      // plus jamais forcé à « publié ». Par défaut publié si non précisé.
      isPublished: chapterData.isPublished ?? true,
      order: chapterData.order ?? nextOrder,
      // Tome cible (créé directement DANS un tome depuis l'atelier), ou null.
      tomeId: chapterData.tomeId ?? null,
      // Compteurs à 0 (alignés sur le serveur) : un chapitre tout neuf n'a pas
      // « 1 vue / 1 lecture ».
      views: 0,
      reads: 0
    };

    setStories(prev => prev.map(s => (s.id === storyId ? { ...s, chapters: [...s.chapters, newChapter] } : s)));
    // Envoi au serveur HORS du « updater » de setState (React peut rejouer un
    // updater : l'appel partait alors deux fois → doublon / erreur 500).
    fetchOrThrow(`/api/stories/${storyId}/chapters`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(newChapter)
    }).then(() => refreshCurrentUser()).catch(e => reportAuthorWriteFailure(
      'Erreur ajout de chapitre', e,
      () => setStories(prev => prev.map(s => (s.id === storyId ? { ...s, chapters: s.chapters.filter(ch => ch.id !== newChapter.id) } : s))),
    ));

    return newChapter; // l'éditeur immersif s'en sert pour passer en mode mise à jour
  };

  const handleUpdateChapter = (storyId: string, chapterId: string, updatedChapter: Partial<Chapter>) => {
    // Calcul HORS de l'updater setState (un updater peut être rejoué : le PUT
    // partait deux fois en StrictMode), puis un seul appel serveur.
    const story = stories.find(s => s.id === storyId);
    const prevCh = story?.chapters.find(ch => ch.id === chapterId);
    if (!story || !prevCh) {
      // Chapitre pas encore visible dans ce rendu (ajouté juste avant) : fusion
      // fonctionnelle locale + envoi du patch tel quel.
      setStories(prev => prev.map(s => (s.id === storyId
        ? { ...s, chapters: s.chapters.map(c => (c.id === chapterId ? { ...c, ...updatedChapter } : c)) }
        : s)));
      fetchOrThrow(`/api/stories/${storyId}/chapters/${chapterId}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(updatedChapter)
      }).then(() => refreshCurrentUser()).catch(e => reportAuthorWriteFailure('Erreur édition chapitre', e, () => {}));
      return;
    }
    // Mise en ligne : on date tout de suite le chapitre (sinon « Publié le
    // Invalid Date » s'affiche jusqu'au prochain rechargement).
    const patch = updatedChapter.isPublished && !prevCh.isPublished && !updatedChapter.publishDate
      ? { ...updatedChapter, publishDate: new Date().toISOString().split('T')[0] }
      : updatedChapter;
    const matchChapter = { ...prevCh, ...patch };
    // Texte non chargé (liste résumé) : ne JAMAIS renvoyer le contenu vide au
    // serveur (il effacerait le chapitre) ; seul le patch fourni part.
    const body = hasStoryContent(story) || typeof patch.content === 'string' ? matchChapter : { ...matchChapter, content: undefined };
    const replaceChapter = (ch: Chapter) => setStories(prev => prev.map(s => (s.id === storyId
      ? { ...s, chapters: s.chapters.map(c => (c.id === chapterId ? ch : c)) }
      : s)));
    replaceChapter(matchChapter);
    fetchOrThrow(`/api/stories/${storyId}/chapters/${chapterId}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body)
    }).then(() => refreshCurrentUser()).catch(e => reportAuthorWriteFailure(
      'Erreur édition chapitre', e, () => replaceChapter(prevCh),
    ));
  };

  const handleDeleteChapter = (storyId: string, chapterId: string) => {
    const story = stories.find(s => s.id === storyId);
    const removed = story?.chapters.find(ch => ch.id === chapterId);
    if (!story || !removed) return;
    const removedIndex = story.chapters.findIndex(ch => ch.id === chapterId);
    setStories(prev => prev.map(s => (s.id === storyId ? { ...s, chapters: s.chapters.filter(ch => ch.id !== chapterId) } : s)));
    fetchOrThrow(`/api/stories/${storyId}/chapters/${chapterId}`, {
      method: 'DELETE',
      headers: authHeaders()
    }).then(() => refreshCurrentUser()).catch(e => reportAuthorWriteFailure(
      'Erreur d’effacement chapitre', e,
      () => setStories(prev => prev.map(s => {
        if (s.id !== storyId || s.chapters.some(ch => ch.id === chapterId)) return s;
        const chapters = [...s.chapters];
        chapters.splice(Math.min(removedIndex, chapters.length), 0, removed);
        return { ...s, chapters };
      })),
    ));
  };

  // ----- Tomes (optionnels) : gestion depuis l'atelier -----
  // Création : on attend la réponse serveur pour récupérer l'id réel du tome
  // (nécessaire pour y assigner ensuite des chapitres).
  const handleCreateTome = async (storyId: string, title: string) => {
    const clean = title.trim();
    if (!clean) return;
    try {
      const res = await fetch(`/api/stories/${storyId}/tomes`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ title: clean }),
      });
      if (!res.ok) { alert(t('errors.tomeFailed')); return; }
      const tome = await res.json();
      setStories(prev => prev.map(s => (s.id === storyId ? { ...s, tomes: [...(s.tomes || []), tome] } : s)));
    } catch {
      alert(t('errors.tomeNetwork'));
    }
  };

  // Import de chapitres depuis un document (Word/texte) : on POST SÉQUENTIELLEMENT
  // (await) pour que le serveur assigne des ordres consécutifs sans collision.
  // Importés en BROUILLON : l'auteur relit/ajuste puis publie quand il veut.
  // Renvoie le nombre de chapitres réellement créés.
  const handleImportChapters = async (
    storyId: string,
    chapters: { title: string; content: string }[],
    tomeId?: string | null,
  ): Promise<number> => {
    let created = 0;
    let words = 0;
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i];
      try {
        const res = await fetch(`/api/stories/${storyId}/chapters`, {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            title: (ch.title || '').trim() || `Chapitre importé ${i + 1}`,
            content: ch.content || '',
            isPublished: false, // brouillon : relecture avant publication
            tomeId: tomeId || null, // range directement dans le tome choisi (ou hors tome)
          }),
        });
        if (!res.ok) continue;
        const newChapter = await res.json();
        words += (ch.content || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
        setStories(prev => prev.map(s => (s.id === storyId ? { ...s, chapters: [...s.chapters, newChapter] } : s)));
        created++;
      } catch {
        /* un chapitre en échec n'interrompt pas l'import des autres */
      }
    }
    if (created > 0) {
      handleUpdateAndVerifyUserStats(st => {
        st.chaptersPublished = st.chaptersPublished + created;
        st.wordsWritten = st.wordsWritten + words;
      });
      refreshCurrentUser();
    }
    return created;
  };

  const handleRenameTome = (storyId: string, tomeId: string, title: string) => {
    const clean = title.trim();
    if (!clean) return;
    const previousTitle = stories.find(s => s.id === storyId)?.tomes?.find(tm => tm.id === tomeId)?.title;
    const setTomeTitle = (title: string) => setStories(prev => prev.map(s => (s.id === storyId
      ? { ...s, tomes: (s.tomes || []).map(tm => (tm.id === tomeId ? { ...tm, title } : tm)) }
      : s)));
    setTomeTitle(clean);
    fetchOrThrow(`/api/tomes/${tomeId}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ title: clean }),
    }).catch(e => reportAuthorWriteFailure('Erreur renommage tome', e, () => {
      if (previousTitle !== undefined) setTomeTitle(previousTitle);
    }));
  };

  // Suppression : le tome disparaît, ses chapitres redeviennent « hors tome »
  // (jamais supprimés — miroir du SetNull côté serveur).
  const handleDeleteTome = (storyId: string, tomeId: string) => {
    const snapshot = stories.find(s => s.id === storyId);
    setStories(prev => prev.map(s => {
      if (s.id !== storyId) return s;
      return {
        ...s,
        tomes: (s.tomes || []).filter(t => t.id !== tomeId),
        chapters: s.chapters.map(ch => (ch.tomeId === tomeId ? { ...ch, tomeId: null } : ch)),
      };
    }));
    fetchOrThrow(`/api/tomes/${tomeId}`, { method: 'DELETE', headers: authHeaders() })
      .catch(e => reportAuthorWriteFailure('Erreur suppression tome', e, () => {
        if (snapshot) setStories(prev => prev.map(s => (s.id === storyId ? { ...s, tomes: snapshot.tomes, chapters: snapshot.chapters } : s)));
      }));
  };

  // Messages operations
  const handleSendMessage = async (conversationId: string, content: string, replyToId?: string | null) => {
    if (!currentUser) return false;

    const tempMsgId = `msg_temp_${Date.now()}`;
    const newMsg: Message = {
      id: tempMsgId,
      senderId: currentUser.id,
      conversationId,
      content,
      date: new Date().toISOString(),
      isRead: false,
      sender: currentUser,
      replyToId: replyToId || null
    };

    // Optimistically add message to the correct conversation
    setConversations(prev => prev.map(c => {
      if (c.id === conversationId) {
        return {
          ...c,
          updatedAt: new Date().toISOString(),
          messages: [...c.messages, newMsg]
        };
      }
      return c;
    }));

    // Send new chat message to Express service
    return fetch('/api/messages', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ conversationId, content, replyToId: replyToId || undefined })
    })
    .then(async (res) => {
      if (res.ok) {
        const savedMsg = await res.json();
        // Replace temporary message with final saved message. Si j'etais
        // l'initiateur d'une demande PENDING, je decremente mon quota affiche.
        setConversations(prev => prev.map(c => {
          if (c.id === conversationId) {
            const isPendingRequester = c.requestStatus === 'PENDING' && c.requesterId === currentUser.id;
            return {
              ...c,
              requestMessagesLeft: isPendingRequester && typeof c.requestMessagesLeft === 'number'
                ? Math.max(0, c.requestMessagesLeft - 1)
                : c.requestMessagesLeft,
              // Dedoublonne si le message definitif est deja arrive (rafraichissement).
              messages: mergeMessageLists(c.messages.filter(m => m.id !== tempMsgId), [{ ...savedMsg, date: savedMsg.createdAt }])
            };
          }
          return c;
        }));
        return true;
      } else {
        let errMsg = t('errors.messageSend');
        let errCode = '';
        try {
          const data = await res.json();
          errMsg = data.error || errMsg;
          errCode = data.code || '';
        } catch (jsonErr) {
          // response is not JSON
        }
        // Limite de demande de message atteinte : on fige le quota a 0 pour
        // verrouiller le composer (au lieu d'un simple message d'erreur).
        if (errCode === 'MESSAGE_REQUEST_LIMIT' || errCode === 'MESSAGE_REQUEST_REJECTED') {
          setConversations(prev => prev.map(c => c.id === conversationId ? { ...c, requestMessagesLeft: 0 } : c));
        }
        alert(errMsg);
        // Revert optimistic update
        setConversations(prev => prev.map(c => {
          if (c.id === conversationId) {
            return {
              ...c,
              messages: c.messages.filter(m => m.id !== tempMsgId)
            };
          }
          return c;
        }));
        return false;
      }
    })
    .catch(e => {
      console.error('[PLUME] Erreur envoi message backend :', e);
      alert(t('errors.messageSendNetwork'));
      // Revert optimistic update
      setConversations(prev => prev.map(c => {
        if (c.id === conversationId) {
          return {
            ...c,
            messages: c.messages.filter(m => m.id !== tempMsgId)
          };
        }
        return c;
      }));
      return false;
    });
  };

  // Applique une mise à jour de message (édition / suppression globale) localement.
  const applyMessageUpdate = (updated: Message) => {
    setConversations(prev => prev.map(c => c.id === (updated.conversationId || c.id)
      ? { ...c, messages: c.messages.map(m => m.id === updated.id ? { ...m, ...updated, date: (updated as any).createdAt || m.date } : m.replyTo?.id === updated.id ? { ...m, replyTo: { ...m.replyTo, ...updated } } : m) }
      : c));
  };

  // Modifier un message texte (≤ 5 min côté serveur).
  const handleEditMessage = (messageId: string, content: string) => {
    fetch(`/api/messages/${messageId}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ content }),
    })
      .then(async (res) => {
        if (res.ok) applyMessageUpdate(await res.json());
        else { const d = await res.json().catch(() => ({})); alert(d.error || t('errors.editFailed')); }
      })
      .catch(() => alert(t('errors.editFailedNetwork')));
  };

  // Supprimer un message pour tout le monde (mes messages uniquement).
  const handleDeleteMessageForEveryone = (messageId: string) => {
    fetch(`/api/messages/${messageId}`, { method: 'DELETE', headers: authHeaders() })
      .then(async (res) => {
        if (res.ok) applyMessageUpdate(await res.json());
        else { const d = await res.json().catch(() => ({})); alert(d.error || t('errors.deleteFailed')); }
      })
      .catch(() => alert(t('errors.deleteFailedNetwork')));
  };

  const handleDeleteConversation = async (conversationId: string) => {
    // Retrait optimiste de l'UI, puis suppression serveur (cascade des messages).
    const removeLocally = () => {
      setConversations(prev => prev.filter(c => c.id !== conversationId));
      setActiveConversationId(prev => (prev === conversationId ? '' : prev));
    };
    try {
      const res = await fetch(`/api/conversations/${conversationId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.ok || res.status === 404) {
        removeLocally();
        return true;
      } else {
        let msg = t('errors.conversationDelete');
        try { const d = await res.json(); if (d.error) msg = d.error; } catch {}
        alert(msg);
        return false;
      }
    } catch {
      alert(t('errors.conversationDeleteNetwork'));
      return false;
    }
  };

  // Repondre a une demande de message (facon TikTok) : accepter -> echanges
  // illimites ; refuser -> l'initiateur ne peut plus ecrire.
  const handleRespondToMessageRequest = async (conversationId: string, accept: boolean) => {
    const newStatus = accept ? 'ACCEPTED' : 'REJECTED';
    try {
      const res = await fetch(`/api/conversations/${conversationId}/request/${accept ? 'accept' : 'reject'}`, {
        method: 'POST', headers: authHeaders(),
      });
      if (res.ok) {
        setConversations(previous => previous.map(conversation => conversation.id === conversationId ? { ...conversation, requestStatus: newStatus as any } : conversation));
      } else {
        let msg = t('errors.requestFailed');
        try { const d = await res.json(); if (d.error) msg = d.error; } catch {}
        alert(msg);
      }
    } catch {
      alert(t('errors.requestFailedNetwork'));
    }
  };

  // Un seul appel de creation a la fois par destinataire (anti double-tap).
  const startConvInflightRef = React.useRef<Record<string, Promise<Conversation>>>({});
  const handleStartConversation = (participantIds: string[]): Promise<Conversation> => {
    const key = [...participantIds].sort().join('|');
    const inflight = startConvInflightRef.current[key];
    if (inflight) return inflight;
    const p = doStartConversation(participantIds).finally(() => { delete startConvInflightRef.current[key]; });
    startConvInflightRef.current[key] = p;
    return p;
  };
  const doStartConversation = async (participantIds: string[]): Promise<Conversation> => {
    const targetUserId = participantIds.find(id => id !== currentUser?.id);
    if (currentUser?.id?.startsWith("user_") || (targetUserId && targetUserId.startsWith("user_"))) {
      console.error("[PLUME ERROR] Un ID commence par 'user_' ou correspond à un compte de démonstration interdit.");
    }
    try {
      const res = await fetch('/api/conversations', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ participantIds })
      });
      if (res.ok) {
        const conversation = await res.json();
        const mappedConv = {
          ...conversation,
          messages: (conversation.messages || []).map((m: any) => ({
            ...m,
            date: m.createdAt
          }))
        };
        // Prepend it if not already present
        setConversations(prev => {
          if (prev.some(c => c.id === mappedConv.id)) return prev;
          return [mappedConv, ...prev];
        });
        return mappedConv;
      } else {
        const errorData = await res.json();
        throw new Error(errorData.error || t('errors.conversationCreate'));
      }
    } catch (e) {
      console.error(e);
      throw e;
    }
  };

  // Admin Operations
  const handleToggleUserVerification = async (userId: string) => {
    // Le SERVEUR décide : on n'envoie que la demande (isVerified souhaité) et on
    // applique la valeur renvoyée. Les badges authorVerified des récits sont
    // dérivés côté serveur de l'auteur : plus de PUT par récit.
    const target = allUsers.find(u => u.id === userId);
    if (!target) return;
    try {
      const res = await fetchOrThrow(`/api/users/${userId}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ isVerified: !target.isVerified })
      });
      const saved = await res.json().catch(() => null);
      const verified = typeof saved?.isVerified === 'boolean' ? saved.isVerified : !target.isVerified;
      setAllUsers(prev => prev.map(u => (u.id === userId ? { ...u, isVerified: verified } : u)));
      if (currentUser?.id === userId) setCurrentUser(prev => (prev ? { ...prev, isVerified: verified } : prev));
      setStories(prev => prev.map(st => (st.authorId === userId ? { ...st, authorVerified: verified } : st)));
    } catch (e) {
      reportAuthorWriteFailure('Erreur de certification Admin backend', e, () => {});
    }
  };


  // Mise en avant (admin) d'un COMPTE.
  const handleToggleUserFeatured = async (userId: string) => {
    const target = allUsers.find((u) => u.id === userId);
    if (!target) return;
    const next = !target.featured;
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ id: userId, featured: next }),
      });
      if (!res.ok) { alert(t('admin.featureFailed')); return; }
      const updated = await res.json();
      setAllUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, featured: updated.featured } : u)));
      alert(next ? t('admin.userFeatured') : t('admin.userUnfeatured'));
    } catch { alert(t('common:networkError')); }
  };

  // Mise en avant (admin) d'un RÉCIT.
  const handleToggleStoryFeatured = async (storyId: string) => {
    const target = stories.find((s) => s.id === storyId);
    if (!target) return;
    const next = !target.featured;
    try {
      const res = await fetch(`/api/stories/${storyId}`, {
        method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ ...target, featured: next }),
      });
      if (!res.ok) { alert(t('admin.featureFailed')); return; }
      const updated = await res.json();
      setStories((prev) => prev.map((s) => (s.id === storyId ? { ...s, featured: updated.featured } : s)));
      alert(next ? t('admin.storyFeatured') : t('admin.storyUnfeatured'));
    } catch { alert(t('common:networkError')); }
  };

  const handleBanUser = async (userId: string) => {
    // Suspension RÉELLE côté serveur : bloque la connexion et dépublie les
    // récits (réversible). Sans cet appel, un compte « banni » réapparaîtrait
    // au rechargement et pourrait toujours se reconnecter.
    try {
      const res = await fetch(`/api/users/${userId}/ban`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ banned: true }),
      });
      if (!res.ok) {
        let msg = t('admin.banFailed');
        try { const d = await res.json(); if (d.error) msg = d.error; } catch {}
        alert(msg);
        return;
      }
      // Reflète l'état serveur : compte marqué suspendu (conservé dans la liste
      // admin pour permettre la réactivation), récits dépubliés.
      setAllUsers(prev => prev.map(u => u.id === userId ? { ...u, isBanned: true } : u));
      setStories(prev => prev.filter(s => s.authorId !== userId));
      alert(t('admin.banned'));
    } catch {
      alert(t('admin.banNetwork'));
    }
  };

  const handleUnbanUser = async (userId: string) => {
    // Réactivation : lève la suspension côté serveur (login de nouveau possible).
    // Les récits restent en brouillon — à l'auteur de les republier.
    try {
      const res = await fetch(`/api/users/${userId}/ban`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ banned: false }),
      });
      if (!res.ok) {
        let msg = t('admin.unbanFailed');
        try { const d = await res.json(); if (d.error) msg = d.error; } catch {}
        alert(msg);
        return;
      }
      setAllUsers(prev => prev.map(u => u.id === userId ? { ...u, isBanned: false } : u));
      alert(t('admin.unbanned'));
    } catch {
      alert(t('admin.unbanNetwork'));
    }
  };

  const handleDeleteStory = (storyId: string) => {
    // Sauvegarde pour pouvoir ANNULER si le serveur refuse (sinon on affichait
    // « supprimé » alors que rien n'avait ete supprime cote serveur).
    const prevStories = stories;
    const prevComments = comments;
    setStories(prev => prev.filter(s => s.id !== storyId));
    setComments(prev => prev.filter(c => c.storyId !== storyId));

    fetch(`/api/stories/${storyId}`, { method: 'DELETE', headers: authHeaders() })
      .then(async (res) => {
        if (res.ok || res.status === 204) { refreshCurrentUser(); return; }
        const d = await res.json().catch(() => ({}));
        setStories(prevStories);
        setComments(prevComments);
        alert(d.error || t('errors.storyDeleteFailed'));
      })
      .catch(() => {
        setStories(prevStories);
        setComments(prevComments);
        alert(t('errors.deleteFailedNetwork'));
      });
  };

  const handleDismissFlag = async (storyId: string) => {
    const story = stories.find(st => st.id === storyId);
    if (!story) return;
    const updated = { ...story, isFlagged: false, flagReason: undefined };
    try {
      await fetchOrThrow(`/api/stories/${storyId}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(updated)
      });
      setStories(prev => prev.map(st => (st.id === storyId ? { ...st, isFlagged: false, flagReason: undefined } : st)));
    } catch (e) {
      reportAuthorWriteFailure('Erreur absoudre signalement récit backend', e, () => {});
    }
  };

  const handleDismissUserFlag = async (userId: string) => {
    try {
      await fetchOrThrow(`/api/users/${userId}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ isFlagged: false, flagReason: null })
      });
      setAllUsers(prev => prev.map(u => (u.id === userId ? { ...u, isFlagged: false, flagReason: undefined } : u)));
    } catch (e) {
      reportAuthorWriteFailure('Erreur absoudre signalement compte backend', e, () => {});
    }
  };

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

  // Wrap fetch globally to catch 401 errors
  useEffect(() => {
    const originalFetch = window.fetch;
    // Routes pour lesquelles un 401 est NORMAL et ne doit JAMAIS déclencher le
    // message « session expirée » : connexion/OTP (échec de saisie) et la sonde
    // de session /api/auth/me (un 401 y signifie simplement « pas connecté »,
    // déjà géré silencieusement par refreshUsersData au démarrage).
    const ignore401 = (url: string) =>
      url.includes('/api/auth/login') ||
      url.includes('/api/auth/verify-otp') ||
      url.includes('/api/auth/otp/request') ||
      url.includes('/api/auth/me');

    window.fetch = async (input, init) => {
      const response = await originalFetch(input, init);
      // IMPORTANT : on NE déconnecte JAMAIS automatiquement sur un 401 reçu en
      // cours d'usage. C'était la cause de la boucle de connexion : un seul 401
      // transitoire (requête bancale, serveur froid, course juste après le
      // login) suffisait à détruire une session pourtant valide. La validité de
      // session est vérifiée UNIQUEMENT au démarrage (bootstrap + filet /auth/me)
      // et lors d'une déconnexion explicite par l'utilisateur. Ici, on se
      // contente de tracer le 401 ; la requête concernée échoue simplement.
      if (response.status === 401) {
        const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (!ignore401(urlStr)) {
          console.warn('[AUTH] 401 sur', urlStr, '(vérification de session déclenchée).');
          // CONFIRMATION avant d'alerter : un 401 isolé/transitoire ne suffit
          // pas. On sonde /api/auth/me (au plus 1 fois/minute) ; si la sonde
          // elle-même est en 401/403, la session est réellement morte → bannière
          // « se reconnecter ». Toujours PAS de déconnexion automatique.
          const now = Date.now();
          if (isAuthenticatedRef.current && now - sessionProbeAtRef.current > 60_000) {
            sessionProbeAtRef.current = now;
            originalFetch('/api/auth/me', { headers: authHeaders() })
              .then((r) => { if (r.status === 401 || r.status === 403) setSessionExpired(true); })
              .catch(() => {});
          }
        }
      }
      return response;
    };
    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  // Filter stories the logged-in user is allowed to access
  const userAge = calculateAge(currentUser?.birthDate);
  const allowedStories = stories.filter(story => {
    // Current user can always access / read their own works
    if (story.authorId === currentUser?.id) return true;
    
    // Otherwise check age range compliance
    return isUserAgeAllowed(userAge, story.ageRating);
  });

  // Resume Reading lookup
  const resumeStory = lastReadProgress ? allowedStories.find(s => s.id === lastReadProgress.storyId) : null;

  // Filter out draft books for display on home tab
  const publishedStories = allowedStories.filter(s => s.status === 'Publié' && !s.isFlagged);
  const userWritings = currentUser ? stories.filter(s => s.authorId === currentUser.id) : [];

  const handleRecordStoryView = (storyId: string) => {
    const targetStory = stories.find((story) => story.id === storyId) || selectedStoryForReading;
    if (!targetStory || targetStory.id !== storyId) return targetStory || null;

    // L'auteur ne doit pas augmenter les vues de son propre livre.
    if (targetStory.authorId === currentUser?.id) return targetStory;

    const viewMap = readLikeMap(STORY_VIEWERS_STORAGE_KEY);
    const initialViewedBy = mergeLikeIds(realIds(viewMap[storyId]), realIds(targetStory.viewedBy));

    // Deja vu sur cet appareil : on n'incremente rien, on conserve le total serveur.
    if (initialViewedBy.includes(currentUser.id)) {
      return {
        ...targetStory,
        viewedBy: initialViewedBy,
        views: Math.max(initialViewedBy.length, targetStory.views || 0),
      };
    }

    const nextViewedBy = [...initialViewedBy, currentUser.id];
    // Marque locale = uniquement SA propre vue (dedoublonnage sur cet appareil).
    viewMap[storyId] = [currentUser.id];
    saveLikeMap(STORY_VIEWERS_STORAGE_KEY, viewMap);

    // Vue optimiste : on ajoute +1 au total SERVEUR (et non a la liste locale, qui
    // ne contient que cet appareil). Le vrai comptage anti-gonflage (1 / 6 h) est
    // fait par le serveur via /api/stories/:id/read, repris au prochain chargement.
    const nextViews = (targetStory.views || 0) + 1;
    let updatedStoryForSync: Story | null = null;

    setStories((prevStories) => {
      const nextStories = prevStories.map((item) => {
        if (item.id !== storyId) return item;

        updatedStoryForSync = {
          ...item,
          viewedBy: nextViewedBy,
          views: nextViews,
        };

        return updatedStoryForSync;
      });

      return nextStories;
    });

    return updatedStoryForSync || {
      ...targetStory,
      viewedBy: nextViewedBy,
      views: nextViews,
    };
  };

  // Note personnelle de l'utilisateur par histoire (la moyenne publique vit dans story.rating).
  const [myRatings, setMyRatings] = useState<Record<string, number>>({});

  const handleRateStory = (storyId: string, value: number) => {
    const previousRating = myRatings[storyId];
    const rollback = () => setMyRatings(prev => {
      const next = { ...prev };
      if (previousRating === undefined) delete next[storyId];
      else next[storyId] = previousRating;
      return next;
    });
    setMyRatings(prev => ({ ...prev, [storyId]: value })); // retour visuel immédiat
    fetch(`/api/stories/${storyId}/rate`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ value }),
    })
      .then(res => {
        if (!res.ok) { rollback(); return null; }
        return res.json();
      })
      .then(data => {
        if (data && typeof data.rating === 'number') {
          setStories(prev => prev.map(s => (s.id === storyId ? { ...s, rating: data.rating } : s)));
          setSelectedStoryForReading(prev => (prev && prev.id === storyId ? { ...prev, rating: data.rating } : prev));
          setMyRatings(prev => ({ ...prev, [storyId]: data.myRating }));
        }
      })
      .catch(e => { rollback(); console.error('[PLUME] Erreur de notation :', e); });
  };

  // Ouvre un récit. Par défaut on présente d'abord la FICHE (synopsis +
  // sommaire) ; si la lecture est déjà commencée, on reprend directement dans
  // le texte. `force` permet d'entrer dans la lecture depuis la fiche.
  const handleSelectStoryForReading = (story: Story, opts?: { force?: boolean }) => {
    const age = calculateAge(currentUser?.birthDate);
    if (!isUserAgeAllowed(age, story.ageRating) && story.authorId !== currentUser?.id) {
      alert(t('errors.ageRestricted', { rating: story.ageRating === 'all' || !story.ageRating ? t('errors.allAges') : t('errors.agePlus', { age: story.ageRating }), age }));
      return;
    }
    const freshStory = stories.find((s) => s.id === story.id) || story;
    const viewedStory = handleRecordStoryView(freshStory.id) || freshStory;

    if (!opts?.force) {
      const prog = getBookProgress(currentUser?.id, viewedStory.id);
      const alreadyStarted = !!prog && ((prog.chapterIndex || 0) > 0 || (prog.percent || 0) > 0);
      if (!alreadyStarted) {
        // Première ouverture : on montre la fiche (synopsis + chapitres/tomes).
        setSelectedStoryForDetail(viewedStory);
        setSelectedStoryForReading(null);
        return;
      }
    }
    setSelectedStoryForDetail(null);
    setSelectedStoryForReading(viewedStory);

    // Charge la note réelle (moyenne + ma note) pour cette histoire.
    fetch(`/api/stories/${viewedStory.id}/rating`, { headers: authHeaders() })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!data) return;
        setMyRatings(prev => ({ ...prev, [viewedStory.id]: data.myRating || 0 }));
        if (typeof data.rating === 'number') {
          setStories(prev => prev.map(s => (s.id === viewedStory.id ? { ...s, rating: data.rating } : s)));
        }
      })
      .catch(() => {});
  };

  return (
    <div className={`min-h-screen w-full flex flex-col items-center justify-start font-sans transition-colors duration-300 select-none ${
      darkMode 
        ? 'dark text-white bg-[#14100D]' 
        : 'text-[#1F2937] bg-[#F3F4F6]'
    }`}>
      
      {/* Background ambient lighting blur spots (desktop only) */}
      <div className="hidden md:block absolute left-0 top-0 w-96 h-96 rounded-full bg-[#7C3AED]/5 blur-3xl pointer-events-none" />
      <div className="hidden md:block absolute right-0 bottom-0 w-96 h-96 rounded-full bg-[#7C3AED]/5 blur-3xl pointer-events-none" />

      {/* Bandeau HORS-LIGNE : visible en haut dès que le réseau tombe. */}
      {isOffline && (
        <div className="fixed top-0 inset-x-0 z-[2147482000] bg-amber-500 text-black text-[11px] font-black uppercase tracking-wider text-center py-1.5 shadow" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          {t('banner.offline')}
          {pendingActions > 0 && ` · ${t('banner.pending', { count: pendingActions })}`}
        </div>
      )}
      {/* De retour en ligne mais file non vide : synchronisation en cours. */}
      {!isOffline && pendingActions > 0 && (
        <div className="fixed top-0 inset-x-0 z-[2147482000] bg-[#7C3AED] text-white text-[11px] font-black uppercase tracking-wider text-center py-1.5 shadow" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          {t('banner.syncing', { count: pendingActions })}
        </div>
      )}
      {/* Réveil du serveur (démarrage à froid du plan gratuit) : écran de marque
          plutôt qu'une page qui semble morte pendant 30-60 s. */}
      {serverWaking && (
        <div className="fixed inset-0 z-[2147482500] bg-[#0E0E14] flex flex-col items-center justify-center gap-6 px-8 text-center animate-fade-in select-none">
          <img
            src="/plume-icon.png"
            alt="PLUME"
            className="w-20 h-20 animate-bounce drop-shadow-[0_0_24px_rgba(124,58,237,0.45)]"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
          />
          <div className="space-y-2">
            <h2 className="text-xl font-black text-white tracking-wide">{t('waking.title')}</h2>
            <p className="text-sm text-[#D7C9F7] leading-relaxed max-w-xs mx-auto">
              {t('waking.body')}
              <br />{t('waking.thanks')}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#9B78EA] animate-pulse" />
            <span className="w-2 h-2 rounded-full bg-[#9B78EA] animate-pulse" style={{ animationDelay: '200ms' }} />
            <span className="w-2 h-2 rounded-full bg-[#9B78EA] animate-pulse" style={{ animationDelay: '400ms' }} />
          </div>
        </div>
      )}

      {/* Session expirée (401 confirmé par sonde) : sans cette bannière, toutes
          les actions échouaient en silence avec une interface « verte ». */}
      {sessionExpired && isAuthenticated && (
        <div className="fixed top-0 inset-x-0 z-[2147482001] bg-red-600 text-white text-[11px] font-black uppercase tracking-wider text-center py-1.5 shadow flex items-center justify-center gap-3 px-3" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <span>{t('session.expired')}</span>
          <button
            onClick={() => { setSessionExpired(false); handleLogout(); }}
            className="underline decoration-2 underline-offset-2 shrink-0"
          >
            {t('reconnect')}
          </button>
        </div>
      )}

      {/* Bandeau d'installation PWA (web uniquement, masqué si déjà installée). */}
      <InstallPrompt />

      {/* Main Responsive Mobile-First Centered Container. La marge de securite
          HAUTE est portee par l'en-tete lui-meme (un seul bloc continu, pas de
          bande separee). Les ecrans sans en-tete (auth) gerent leur propre marge. */}
      <div className="relative w-full max-w-xl lg:max-w-none min-h-screen mx-auto flex flex-col overflow-hidden bg-[#FAF8FD] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] shadow-xl md:border-x md:border-[#ECE7F3] md:dark:border-[#3A2F27] lg:border-x-0 justify-center">
        {!isAuthenticated ? (
          <AuthView
            onLoginSuccess={(user) => {
              setCurrentUser(user);
              setIsAuthenticated(true);
              setSessionExpired(false);
              // Recharge les données du COMPTE (favoris, listes, progression…)
              // sans attendre un redémarrage : sinon l'app restait sur les
              // données locales de l'appareil (divergence app / PWA).
              hydrateAccountData(user).catch(() => {});
              // Données réservées aux membres (non chargées avant la connexion).
              refreshUsersData().catch(() => {});
              fetch('/api/comments', { headers: authHeaders() })
                .then((r) => (r.ok ? r.json() : null))
                .then((c) => { if (c) setComments(c.map((comment: Comment) => normalizeCommentLikesFromStorage(comment))); })
                .catch(() => {});
              fetchConversationsList();
            }}
            onRegisterSuccess={(newUser) => {
              setAllUsers([...allUsers, newUser]);
              setCurrentUser(newUser);
              setIsAuthenticated(true);
              hydrateAccountData(newUser).catch(() => {});
            }}
          />
        ) : !currentUser ? (
          // Session « connectée » mais profil pas encore (re)chargé : on affiche
          // un écran d'attente plutôt que de rendre l'app avec un utilisateur
          // indéfini — c'était la cause de l'écran noir après connexion
          // (MainNavigation/HomeView lisaient currentUser.role sur undefined).
          <div className="min-h-screen flex flex-col items-center justify-center gap-5 p-8 text-center">
            <div className="text-4xl animate-pulse">🪶</div>
            {profileRecoveryFailed ? (
              <>
                <p className="text-sm font-bold text-gray-700 dark:text-gray-200">{t('recovery.unreachable')}</p>
                <p className="text-xs text-gray-400 max-w-xs">
                  {t('recovery.body')}
                </p>
                <div className="flex flex-col gap-2 w-full max-w-xs">
                  <button
                    onClick={() => { setProfileRecoveryFailed(false); setRecoveryNonce((n) => n + 1); }}
                    className="text-xs font-black uppercase tracking-wider text-white bg-[#7C3AED] px-4 py-3 rounded-xl hover:bg-[#6A2FCF]"
                  >
                    {t('common:retry')}
                  </button>
                  <button
                    onClick={() => {
                      localStorage.removeItem('plume_is_logged_in');
                      localStorage.removeItem('plume_current_user');
                      setAuthToken(null);
                      setIsAuthenticated(false);
                    }}
                    className="text-xs font-black uppercase tracking-wider text-[#6A2FCF] bg-[#EBE4FB] px-4 py-3 rounded-xl hover:bg-[#D7C9F7]"
                  >
                    {t('reconnect')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm font-bold text-gray-500 dark:text-gray-300">{t('recovery.loading')}</p>
                <button
                  onClick={() => {
                    localStorage.removeItem('plume_is_logged_in');
                    localStorage.removeItem('plume_current_user');
                    setAuthToken(null);
                    setIsAuthenticated(false);
                  }}
                  className="text-xs font-black uppercase tracking-wider text-[#6A2FCF] bg-[#EBE4FB] px-4 py-2.5 rounded-xl hover:bg-[#D7C9F7]"
                >
                  {t('reconnect')}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="flex flex-col flex-1 min-h-screen">
            {/* Barre de navigation SUPERIEURE (facon site web) — DESKTOP (>= lg).
                Masquee pendant lecture / chat plein ecran. */}
            {!chatFullscreen && !selectedStoryForReading && (
              <TopNav
                activeTab={activeTab}
                onChangeTab={(tab) => {
                  setViewedUser(null);
                  if (tab === 'admin' && currentUser?.role !== 'Administrateur') setActiveTab('home');
                  else if (tab === 'write' && currentUser?.role === 'Lecteur') setActiveTab('home');
                  else setActiveTab(tab);
                  setSelectedStoryForReading(null);
                }}
                currentUser={currentUser!}
                darkMode={darkMode}
                onToggleDarkMode={handleToggleDarkMode}
                unreadMessagesCount={unreadMessagesTotal}
                notifications={notifications.filter((notification) => notification.targetUserId === currentUser?.id)}
                onMarkNotificationsRead={handleMarkNotificationsRead}
                onOpenNotification={handleOpenNotification}
              />
            )}

            {/* Top Header + barre d'onglets MOBILE — masques quand une discussion
                est ouverte en plein ecran OU pendant la LECTURE d'un livre (mode
                immersif facon WhatsApp : la liseuse a sa propre barre « Quitter »). */}
            {!chatFullscreen && !selectedStoryForReading && !selectedStoryForDetail && (
            <MainNavigation
              activeTab={activeTab}
              onChangeTab={(tab) => {
                setViewedUser(null); // Reset peer visitation
                if (tab === 'admin' && currentUser?.role !== 'Administrateur') {
                  setActiveTab('home');
                } else if (tab === 'write' && currentUser?.role === 'Lecteur') {
                  setActiveTab('home');
                } else {
                  setActiveTab(tab);
                }
                setSelectedStoryForReading(null); // Quits reading screen on tab alteration
              }}
              currentUser={currentUser!}
              onOpenSidebar={() => setIsSidebarOpen(true)}
              darkMode={darkMode}
              onToggleDarkMode={handleToggleDarkMode}
              notifications={notifications.filter((notification) => notification.targetUserId === currentUser?.id)}
              onMarkNotificationsRead={handleMarkNotificationsRead}
              onOpenNotification={handleOpenNotification}
              unreadMessagesCount={unreadMessagesTotal}
            />
            )}

            {/* Side-Drawer filter checklist menu */}
            <LateralMenu
              isOpen={isSidebarOpen}
              onClose={() => setIsSidebarOpen(false)}
              activeFilter={activeFilter}
              onFilterSelect={handleFilterSelect}
              onLogout={handleLogout}
            />

            {/* Main scrollable body container */}
            <PullToRefresh onRefresh={handleGlobalRefresh} className="flex-1 overflow-y-auto pb-28 lg:pb-10 pt-0 scrollbar-none scroll-smooth">

              {/* Frontière de chargement pour les vues découpées (lazy). */}
              <Suspense fallback={(
                <div className="flex items-center justify-center py-24 text-3xl animate-pulse" aria-label={t('common:loading')}>🪶</div>
              )}>

              {/* SPECIAL SCREEN: Reading pane overlay taking precedence */}
              {selectedStoryForReading && readingNeedsContent ? (
                <div className="flex flex-col items-center justify-center gap-4 py-24 text-center" role="status" aria-live="polite">
                  {storyContentError === selectedStoryForReading.id ? (
                    <>
                      <p className="text-[15px] text-[#6B5A48] dark:text-[#B8A992]">{t('reader.contentLoadFailed')}</p>
                      <div className="flex gap-3">
                        <button type="button" onClick={() => { setStoryContentError(null); ensureStoryContent(selectedStoryForReading.id).then((full) => { if (!full) setStoryContentError(selectedStoryForReading.id); }); }} className="rounded-full bg-[#7C3AED] px-4 py-2 text-[14px] font-semibold text-white">{t('reader.retry')}</button>
                        <button type="button" onClick={() => { setSelectedStoryForReading(null); setStartChapterIndex(null); }} className="rounded-full border border-[#7C3AED] px-4 py-2 text-[14px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1]">{t('reader.back')}</button>
                      </div>
                    </>
                  ) : (
                    <div className="text-3xl animate-pulse" aria-label={t('reader.loadingContent')}>🪶</div>
                  )}
                </div>
              ) : selectedStoryForReading ? (
                <ReadingView
                  key={selectedStoryForReading.id}
                  story={selectedStoryForReading}
                  initialChapterIndex={startChapterIndex ?? undefined}
                  onBack={() => { const st = selectedStoryForReading; setSelectedStoryForReading(null); setStartChapterIndex(null); if (st) setSelectedStoryForDetail(st); }}
                  onSelectStory={handleSelectStoryForReading}
                  currentUser={currentUser!}
                  onToggleFeatured={handleToggleStoryFeatured}
                  onFollowAuthor={handleFollowAuthor}
                  comments={comments}
                  onAddComment={handleAddComment}
                  onLikeComment={handleLikeComment}
                  onAddReply={handleAddReply}
                  onDeleteComment={handleDeleteComment}
                  onToggleFavorite={handleToggleFavorite}
                  isFavorited={favorites.includes(selectedStoryForReading.id)}
                  onToggleStoryLike={handleToggleStoryLike}
                  isLiked={(selectedStoryForReading.likedBy || []).includes(currentUser?.id || '') || likedStories.includes(selectedStoryForReading.id)}
                  onRateStory={handleRateStory}
                  userRating={myRatings[selectedStoryForReading.id] || 0}
                  onMarkChapterRead={handleMarkChapterRead}
                  onChapterFullyRead={handleChapterFullyRead}
                  readChapters={readChapterIds}
                  onOpenDiscussion={handleOpenDiscussion}
                  currentlyReading={currentlyReading}
                  completedStories={completedStories}
                  readLater={readLater}
                  onToggleCurrentlyReading={handleToggleCurrentlyReading}
                  onToggleCompletedStories={handleToggleCompletedStories}
                  onToggleReadLater={handleToggleReadLater}
                  onViewProfile={handleViewUserProfile}
                />
              ) : selectedStoryForDetail ? (
                /* FICHE D'ŒUVRE : synopsis + sommaire, avant d'entrer dans le texte. */
                <StoryDetailView
                  key={selectedStoryForDetail.id}
                  story={selectedStoryForDetail}
                  currentUser={currentUser!}
                  onBack={() => setSelectedStoryForDetail(null)}
                  onViewProfile={handleViewUserProfile}
                  isFavorited={favorites.includes(selectedStoryForDetail.id)}
                  onToggleFavorite={handleToggleFavorite}
                  readChapters={readChapterIds}
                  onStartReading={(chapterIndex) => {
                    setStartChapterIndex(chapterIndex);
                    handleSelectStoryForReading(selectedStoryForDetail, { force: true });
                  }}
                />
              ) : (
                /* STANDARD DIRECT VIEW SWITCHERS */
                <>
                  {activeTab === 'home' && (
                    <HomeView
                      currentUser={currentUser!}
                      allUsers={allUsers}
                      stories={allowedStories}
                      favorites={favorites}
                      readChapters={readChapterIds}
                      lastReadProgress={lastReadProgress}
                      onSelectStory={handleSelectStoryForReading}
                      onToggleFavorite={handleToggleFavorite}
                      onFollowAuthor={handleFollowAuthor}
                      onOpenDiscussion={handleOpenDiscussion}
                      onViewProfile={handleViewUserProfile}
                      onOpenPersonalLibrary={() => setActiveTab('library')}
                      onOpenLibrary={(query) => {
                        setActiveFilter(query ? { type: 'search', value: query } : null);
                        setActiveTab('explore');
                      }}
                      onStartWriting={() => setActiveTab(currentUser?.role !== 'Lecteur' ? 'write' : 'profile')}
                    />
                  )}

                  {activeTab === 'library' && (
                    <LibraryView key={currentUser!.id} currentUser={currentUser!} stories={allowedStories}
                      favorites={favorites} currentlyReading={currentlyReading} readLater={readLater} completedStories={completedStories}
                      onSelectStory={story => { setStartChapterIndex(null); handleSelectStoryForReading(story, { force: true }); }}
                      onDiscover={() => { setActiveFilter(null); setActiveTab('explore'); }}
                      onToggleFavorite={handleToggleFavorite} onSetStatus={handleSetLibraryStatus} />
                  )}

                  {activeTab === 'explore' && (
                    <ExplorerView
                      stories={allowedStories}
                      users={allUsers}
                      onSelectStory={(story) => handleSelectStoryForReading(story)}
                      activeFilter={activeFilter}
                      onClearFilter={handleClearFilter}
                      onOpenDiscussion={handleOpenDiscussion}
                      onViewProfile={handleViewUserProfile}
                    />
                  )}

                  {activeTab === 'achievements' && (
                    <AchievementsView currentUser={currentUser} authorActivity={authorActivity} />
                  )}

                  {activeTab === 'write' && currentUser?.role !== 'Lecteur' && (
                    <WriteView
                      currentUser={currentUser!}
                      userStories={userWritings}
                      onCreateStory={handleCreateStory}
                      onUpdateStory={handleUpdateStory}
                      onAddChapter={handleAddChapter}
                      onUpdateChapter={handleUpdateChapter}
                      onDeleteChapter={handleDeleteChapter}
                      onDeleteStory={handleDeleteStory}
                      onCreateTome={handleCreateTome}
                      onRenameTome={handleRenameTome}
                      onDeleteTome={handleDeleteTome}
                      onImportChapters={handleImportChapters}
                      onEnsureStoryContent={ensureStoryContent}
                      comments={comments}
                    />
                  )}

                  {activeTab === 'messages' && (
                    <MessagesView
                      currentUser={currentUser!}
                      allUsers={allUsers}
                      friendIds={serverFriendIds}
                      conversations={conversations}
                      setConversations={setConversations}
                      convHasMore={convHasMore}
                      groupHasMore={groupHasMore}
                      onLoadOlderConversation={loadOlderConversationMessages}
                      onLoadOlderGroup={loadOlderGroupMessages}
                      onStartCall={handleStartCall}
                      onlineUserIds={onlineUserIds}
                      typingUserIds={typingUserIds}
                      recordingUserIds={recordingUserIds}
                      groupRecording={groupRecording}
                      onTyping={(receiverId, isTyping) => socketRef.current?.emit(isTyping ? 'typing' : 'stop_typing', { senderId: currentUser!.id, receiverId })}
                      onVoiceRecording={(receiverId, isRec) => socketRef.current?.emit(isRec ? 'typing' : 'stop_typing', { senderId: currentUser!.id, receiverId, kind: 'voice' })}
                      onGroupVoiceRecording={(groupId, memberIds, isRec) => socketRef.current?.emit(isRec ? 'group_typing' : 'group_stop_typing', { groupId, memberIds, senderName: currentUser!.username, kind: 'voice' })}
                      onViewProfile={handleViewUserProfile}
                      onSyncStickers={(stickers) => handleUpdateProfile({ customStickers: stickers })}
                      onSendMessage={handleSendMessage}
                      onEditMessage={handleEditMessage}
                      onDeleteMessageForEveryone={handleDeleteMessageForEveryone}
                      onDeleteConversation={handleDeleteConversation}
                      onBlockUser={handleBlockUser}
                      onRespondToMessageRequest={handleRespondToMessageRequest}
                      onStartConversation={handleStartConversation}
                      activeConversationId={activeConversationId}
                      setActiveConversationId={setActiveConversationId}
                      groups={groups}
                      setGroups={setGroups}
                      groupMessages={groupMessages}
                      setGroupMessages={setGroupMessages}
                      onCreateGroup={handleCreateGroup}
                      onSendGroupMessage={handleSendGroupMessage}
                      onEditGroupMessage={handleEditGroupMessage}
                      onDeleteGroupMessageForEveryone={handleDeleteGroupMessageForEveryone}
                      groupReads={groupReads}
                      onMarkGroupRead={handleMarkGroupRead}
                      onChatFullscreen={setChatFullscreen}
                      onVisibleConversationChange={handleVisibleConversationChange}
                      onUpdateGroup={handleUpdateGroup}
                      onAddGroupMembers={handleAddGroupMembers}
                      onRemoveGroupMember={handleRemoveGroupMember}
                      groupTyping={groupTyping}
                      onGroupTyping={(groupId, memberIds, isTyping) => socketRef.current?.emit(isTyping ? 'group_typing' : 'group_stop_typing', { groupId, memberIds, senderName: currentUser!.username })}
                      onStartGroupCall={handleStartGroupCall}
                      stories={allowedStories}
                      onSelectStory={handleSelectStoryForReading}
                    />
                  )}

                  {activeTab === 'profile' && (
                    <ProfileView
                      currentUser={currentUser!}
                      authorCertification={authorCertification}
                      authorActivity={authorActivity}
                      viewedUser={viewedUser}
                      onBackToMyProfile={closeViewedProfile}
                      onStartWriting={() => { setViewedUser(null); setActiveTab('write'); window.scrollTo(0, 0); }}
                      onUpdateProfile={handleUpdateProfile}
                      onUpdateAndVerifyUserStats={handleUpdateAndVerifyUserStats}
                      stories={allowedStories}
                      favorites={favorites}
                      onRemoveFavorite={handleToggleFavorite}
                      onAddChapter={handleAddChapter}
                      onUpdateChapter={handleUpdateChapter}
                      onDeleteChapter={handleDeleteChapter}
                      onUpdateStory={handleUpdateStory}
                      onDeleteStory={handleDeleteStory}
                      currentlyReading={currentlyReading}
                      completedStories={completedStories}
                      readLater={readLater}
                      onToggleCurrentlyReading={handleToggleCurrentlyReading}
                      onToggleCompletedStories={handleToggleCompletedStories}
                      onToggleReadLater={handleToggleReadLater}
                      onLogout={handleLogout}
                      onSelectStory={handleSelectStoryForReading}
                      onFollowAuthor={handleFollowAuthor}
                      onOpenDiscussion={handleOpenDiscussion}
                      onViewProfile={handleViewUserProfile}
                      onBlockUser={handleBlockUser}
                      allUsers={allUsers}
                      friendIds={!viewedUser ? serverFriendIds : undefined}
                      themeMode={themeMode}
                      onSetThemeMode={setThemeMode}
                      openSettingsRequest={openSettingsRequest}
                    />
                  )}

                  {activeTab === 'admin' && currentUser.role === 'Administrateur' && (
                    <AdminDashboard
                      currentUser={currentUser}
                      allUsers={allUsers}
                      stories={stories}
                      onToggleUserVerification={handleToggleUserVerification}
                      onBanUser={handleBanUser}
                      onUnbanUser={handleUnbanUser}
                      onToggleUserFeatured={handleToggleUserFeatured}
                      onDeleteStory={handleDeleteStory}
                      onDismissFlag={handleDismissFlag}
                      onDismissUserFlag={handleDismissUserFlag}
                    />
                  )}
                </>
              )}

              </Suspense>

              {/* Pied de page « site web » — DESKTOP uniquement, hors lecture. */}
              {!chatFullscreen && !selectedStoryForReading && (
                <SiteFooter
                  onChangeTab={(tab) => {
                    setViewedUser(null);
                    if (tab === 'admin' && currentUser?.role !== 'Administrateur') setActiveTab('home');
                    else if (tab === 'write' && currentUser?.role === 'Lecteur') setActiveTab('home');
                    else setActiveTab(tab);
                    setSelectedStoryForReading(null);
                  }}
                  canWrite={currentUser?.role === 'Auteur' || currentUser?.role === 'Administrateur'}
                  onLogout={handleLogout}
                />
              )}
            </PullToRefresh>
          </div>
        )}

        {/* BIENVENUE : compte sans date de naissance (typiquement inscription
            Google). On collecte l'age -> debloque l'affichage des oeuvres selon
            l'age, et on informe du mode Lecteur. Non affiche pendant lecture /
            chat plein ecran pour ne pas gener. */}
        {isAuthenticated && currentUser && (!currentUser.birthDate || currentUser.signupCompleted === false) && !chatFullscreen && !selectedStoryForReading && (
          <WelcomeBirthdateModal
            username={currentUser.username}
            needsBirthDate={!currentUser.birthDate}
            needsRole={currentUser.signupCompleted === false}
            onSubmit={handleCompleteSignup}
          />
        )}

        {/* APPEL AUDIO — surcouche globale (entrant / sortant / en cours) */}
        <CallOverlay
          status={callStatus}
          peer={callPeer}
          remoteStream={callRemoteStream}
          onAccept={() => callManagerRef.current?.accept()}
          onReject={() => callManagerRef.current?.reject()}
          onHangup={() => callManagerRef.current?.end()}
          onToggleMute={() => callManagerRef.current?.toggleMute() ?? false}
          onToggleNoise={(on) => { callManagerRef.current?.setNoiseReduction(on); }}
        />

        {/* APPEL DE GROUPE — surcouche (invitation + appel en cours) */}
        {currentUser && (
          <GroupCallOverlay
            activeGroupId={groupCallId}
            participantIds={groupCallParticipants}
            invite={groupCallInvite}
            groups={groups}
            allUsers={allUsers}
            currentUser={currentUser}
            onAccept={acceptGroupCall}
            onDecline={() => setGroupCallInvite(null)}
            onLeave={leaveGroupCall}
            onToggleMute={() => groupCallManagerRef.current?.toggleMute() ?? false}
          />
        )}

        {/* TOASTS : notification temps reel en haut, trophees + messages en bas.
            Centres horizontalement, jamais hors de l'ecran (marge 16px). */}
        <div className="fixed left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-3 w-[calc(100vw-32px)] max-w-sm pointer-events-none font-sans" style={{ top: 'calc(16px + env(safe-area-inset-top))' }} aria-live="polite">
          {realtimeToasts.map((toast) => (
            <div
              key={toast.id}
              className="p-4 rounded-2xl border-[1.5px] bg-[#FAF8FD] dark:bg-[#1E1814] border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA] shadow-[0_4px_16px_rgba(124,58,237,0.12)] flex items-start gap-3 pointer-events-auto animate-slide-up w-full"
            >
              <div className="p-2 bg-[#EBE4FB] text-[#6A2FCF] dark:bg-[#5626A8]/40 dark:text-[#D7C9F7] rounded-xl shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <span className="text-[11px] uppercase tracking-wider font-extrabold text-[#6A2FCF] dark:text-[#B9A2F1] block">
                  {t('notification.toastHeading')}
                </span>
                <h4 className="text-[14px] font-serif font-black leading-tight mt-0.5 break-words">{toast.title}</h4>
                <p className="text-[12px] text-[#5C4F44] dark:text-[#B8A992] leading-normal mt-1 break-words">{toast.message}</p>
              </div>
              <button
                onClick={() => setRealtimeToasts((prev) => prev.filter((item) => item.id !== toast.id))}
                className="-m-2 h-11 w-11 flex items-center justify-center text-[#6B5A48] dark:text-[#B8A992] text-sm font-black shrink-0"
                aria-label={t('common:close')}
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        <div className="fixed left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-3 w-[calc(100vw-32px)] max-w-sm pointer-events-none font-sans" style={{ bottom: 'calc(96px + env(safe-area-inset-bottom))' }} aria-live="polite">
          {appToasts.map((toastItem) => (
            <div key={toastItem.id} role="status" className="px-4 py-3 rounded-2xl border-[1.5px] bg-[#241A14] dark:bg-[#F5F2FD] border-transparent text-[#FAF8FD] dark:text-[#241A14] shadow-[0_4px_16px_rgba(36,26,20,0.18)] flex items-center gap-3 pointer-events-auto animate-slide-up w-full">
              <p className="flex-1 min-w-0 text-[13px] leading-snug break-words">{toastItem.message}</p>
              <button onClick={() => setAppToasts((prev) => prev.filter((x) => x.id !== toastItem.id))} className="-m-2 h-11 w-11 flex items-center justify-center text-sm font-black shrink-0 opacity-80" aria-label={t('common:close')}>✕</button>
            </div>
          ))}
          {unlockedToasts.map(toast => {
            const alertRarity = t(`trophy.rarity.${toast.rarity === 'rare' || toast.rarity === 'epic' || toast.rarity === 'mythic' ? toast.rarity : 'common'}`);
            const accent = toast.rarity === 'mythic' || toast.rarity === 'epic' ? 'border-[#8656E6] dark:border-[#9B78EA]' : 'border-[#ECE7F3] dark:border-[#3A2F27]';
            return (
              <div
                key={toast.id}
                className={`p-4 rounded-2xl border-[1.5px] ${accent} bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] shadow-[0_4px_16px_rgba(124,58,237,0.12)] flex items-start gap-3 pointer-events-auto animate-slide-up w-full`}
              >
                <div className="p-2 bg-[#EBE4FB] dark:bg-[#5626A8]/40 rounded-xl shrink-0" aria-hidden="true">🏆</div>
                <div className="flex-1 min-w-0">
                  <span className="text-[11px] uppercase tracking-wider font-extrabold text-[#6A2FCF] dark:text-[#B9A2F1] block">
                    {t('trophy.unlocked', { rarity: alertRarity })}
                  </span>
                  <h4 className="text-[14px] font-serif font-black leading-tight mt-0.5 break-words">{toast.title}</h4>
                  <p className="text-[12px] text-[#5C4F44] dark:text-[#B8A992] leading-normal mt-1 break-words">{toast.realDesc}</p>
                </div>
                <button
                  onClick={() => setUnlockedToasts(prev => prev.filter(t => t.id !== toast.id))}
                  className="-m-2 h-11 w-11 flex items-center justify-center text-[#6B5A48] dark:text-[#B8A992] text-sm font-black shrink-0"
                  aria-label={t('common:close')}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>

      </div>
    </div>
  );
}

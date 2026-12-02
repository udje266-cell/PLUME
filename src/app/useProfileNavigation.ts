import type { AppTab } from './types';
import type { TFunction } from 'i18next';
import React, { useRef } from 'react';
import { useProfileAutoRefresh } from './useProfileAutoRefresh';
import { hydrateUserStats } from '../utils/achievements';
import { User, AppNotification, type Story, type Conversation } from '../types';

export interface UseProfileNavigationDeps {
  currentUser: User | null;
  setSelectedStoryForReading: React.Dispatch<React.SetStateAction<Story | null>>;
  setViewedUser: React.Dispatch<React.SetStateAction<User | null>>;
  setActiveTab: React.Dispatch<React.SetStateAction<AppTab>>;
  conversations: Conversation[];
  setActiveConversationId: React.Dispatch<React.SetStateAction<string>>;
  handleStartConversation: (participantIds: string[]) => Promise<Conversation>;
  t: TFunction<"app", undefined>;
  viewedUser: User | null;
  authHeaders: (extra?: Record<string, string>) => Record<string, string>;
  setCurrentUser: React.Dispatch<React.SetStateAction<User | null>>;
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  activeTab: AppTab;
  allUsers: User[];
  saveNotifications: (nextNotifications: AppNotification[]) => void;
  notifications: AppNotification[];
  isAuthenticated: boolean;
  openChatFromPush: (conversationId?: string) => void;
  stories: Story[];
  handleSelectStoryForReading: (story: Story, opts?: { force?: boolean; }) => void;
}

export function useProfileNavigation({ currentUser, setSelectedStoryForReading, setViewedUser, setActiveTab, conversations, setActiveConversationId, handleStartConversation, t, viewedUser, authHeaders, setCurrentUser, setAllUsers, activeTab, allUsers, saveNotifications, notifications, isAuthenticated, openChatFromPush, stories, handleSelectStoryForReading }: UseProfileNavigationDeps) {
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

  useProfileAutoRefresh({ viewedUser, currentUser, authHeaders, setViewedUser, setCurrentUser, setAllUsers, activeTab });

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

  return { handleOpenDiscussion, closeViewedProfile, handleViewUserProfile, handleOpenNotification };
}

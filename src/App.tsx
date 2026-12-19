/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useFeatures } from './utils/features';
import { useTranslation } from 'react-i18next';
import { useState, Suspense, useEffect, useCallback } from 'react';
import { lazyWithRetry, preloadLazyScreens } from './utils/lazyWithRetry';
import { User, Story, Comment, type AppNotification } from './types';
import MainNavigation from './components/MainNavigation';
import TopNav from './components/TopNav';
import SiteFooter from './components/SiteFooter';
import WelcomeBirthdateModal from './components/WelcomeBirthdateModal';
import LateralMenu from './components/LateralMenu';
import { installStoryLongPress } from './utils/detailIntent';
import { mergeStoriesKeepingContent, hasStoryContent } from './utils/storyContent';
import { ReportSheet, ModerationNotice, AnnouncementBanner } from './components/moderation/MemberModeration';
// Écrans lourds chargés À LA DEMANDE (morceaux séparés, embarqués dans l'APK) :
// l'accueil démarre sans attendre le lecteur, l'éditeur, la messagerie… Les
// imports sont relancés en cas d'échec (WebView Android) et préchargés en
// tâche de fond après l'affichage de l'accueil (voir lazyWithRetry).
import HomeView from './components/HomeView';
const ExplorerView = lazyWithRetry(() => import('./components/ExplorerView'));
const ReadingView = lazyWithRetry(() => import('./components/ReadingView'));
// Ecrans lourds ou rares : charges a la demande seulement (pas de prechargement).
const WriteView = lazyWithRetry(() => import('./components/WriteView'), { preload: false });
const MessagesView = lazyWithRetry(() => import('./components/MessagesView'));
const ProfileView = lazyWithRetry(() => import('./components/ProfileView'));
const AdminDashboard = lazyWithRetry(() => import('./components/AdminDashboard'), { preload: false });
const AchievementsView = lazyWithRetry(() => import('./components/AchievementsView'), { preload: false });
const ChallengesView = lazyWithRetry(() => import('./components/ChallengesView'), { preload: false });
const LibraryView = lazyWithRetry(() => import('./components/LibraryView'));
import AuthView from './components/AuthView';
import PullToRefresh from './components/PullToRefresh';
import InstallPrompt from './components/InstallPrompt';
import NotificationPrompt from './components/NotificationPrompt';
import BugReportSheet from './components/support/BugReportSheet';
import UserGuide from './components/guide/UserGuide';
import ConfirmHost from './components/ui/ConfirmHost';
import PlumeLoader from './components/PlumeLoader';
import MonthlyRecap from './components/recap/MonthlyRecap';
import ShopView from './components/shop/ShopView';
import { clearShopState, refreshShop } from './utils/shopStore';
import { calculateAge, isUserAgeAllowed } from './utils/age';
import { setAuthToken } from './utils/auth';
const StoryDetailView = lazyWithRetry(() => import('./components/StoryDetailView'));
// Appels : charges seulement si la fonction est activee (desactivee par defaut).
const CallOverlay = lazyWithRetry(() => import('./components/CallOverlay'), { preload: false });
const GroupCallOverlay = lazyWithRetry(() => import('./components/GroupCallOverlay'), { preload: false });
import { getActiveInterlocutorStorageKey } from './app/userStorage';
import { useLikeNormalizers } from './app/useLikeNormalizers';
import { useSocketEvents } from './app/useSocketEvents';
import { useCallControls } from './app/useCallControls';
import { useNetworkStatus } from './app/useNetworkStatus';
import { useLibraryState } from './app/useLibraryState';
import { useProfileNavigation } from './app/useProfileNavigation';
import { useThemeMode } from './app/useThemeMode';
import { useOpenSettingsRequest } from './app/useOpenSettingsRequest';
import { useNativeBackButton } from './app/useNativeBackButton';
import { useAccountLoaders } from './app/useAccountLoaders';
import { useStoriesData } from './app/useStoriesData';
import { useInitialDataLoad } from './app/useInitialDataLoad';
import { useActiveConversationMessages } from './app/useActiveConversationMessages';
import { useSessionSync } from './app/useSessionSync';
import { usePushNavigation } from './app/usePushNavigation';
import { useDeepLinks } from './app/useDeepLinks';
import { useFriendsRefresh } from './app/useFriendsRefresh';
import { useProfileRecovery } from './app/useProfileRecovery';
import { usePersistenceEffects } from './app/usePersistenceEffects';
import { useAppToasts } from './app/useAppToasts';
import { useRealtimeState } from './app/useRealtimeState';
import { useNotifications } from './app/useNotifications';
import { useCoreDataState } from './app/useCoreDataState';
import { useGroupActions } from './app/useGroupActions';
import { authHeaders, mutateServer } from './app/serverSync';
import type { AppTab } from './app/types';
import StatusBanners from './app/components/StatusBanners';
import ProfileLoadingScreen from './app/components/ProfileLoadingScreen';
import ToastStack from './app/components/ToastStack';
import { useAuthorStats } from './app/useAuthorStats';
import { useConversationLoaders } from './app/useConversationLoaders';
import { useStoryViewing } from './app/useStoryViewing';
import { useCommentTargetNavigation } from './app/useCommentTargetNavigation';
import { notificationChapterLabel } from './utils/commentTarget';
import { useFetchInterceptor } from './app/useFetchInterceptor';
import { useLogout } from './app/useLogout';
import { useAdminActions } from './app/useAdminActions';
import { useMessagingActions } from './app/useMessagingActions';
import { useAuthorActions } from './app/useAuthorActions';
import { useRefreshPlan } from './app/useRefreshPlan';
import { useCommentActions } from './app/useCommentActions';
import { useLibraryActions } from './app/useLibraryActions';
import { useSocialActions } from './app/useSocialActions';
import { useAchievementStats } from './app/useAchievementStats';
import { useProfileActions } from './app/useProfileActions';

export default function App() {
  const { t } = useTranslation('app');
  // Appui long sur un livre -> sa fiche de lecture.
  useEffect(() => installStoryLongPress(), []);

  const { unlockedToasts, setUnlockedToasts, appToasts, setAppToasts } = useAppToasts();

  const { socketRef, isAuthenticatedRef, callManagerRef, callStatus, setCallStatus, callPeer, setCallPeer, callRemoteStream, setCallRemoteStream, groupCallManagerRef, groupCallId, setGroupCallId, groupCallParticipants, setGroupCallParticipants, groupCallInvite, setGroupCallInvite, onlineUserIds, setOnlineUserIds, typingUserIds, setTypingUserIds, typingTimeoutsRef, groupTyping, setGroupTyping, groupTypingTimeoutsRef, recordingUserIds, setRecordingUserIds, recordingTimeoutsRef, groupRecording, setGroupRecording, groupRecordingTimeoutsRef, groupReads, setGroupReads, tokenRestored, setTokenRestored, realtimeToasts, setRealtimeToasts } = useRealtimeState();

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

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('plume_is_logged_in') === 'true';
  });

  const { notifications, setNotifications, saveNotifications, createLocalNotification, handleMarkNotificationsRead } = useNotifications({ currentUser, isAuthenticated, authHeaders });

  const { allUsers, setAllUsers, allUsersRef, stories, setStories, storiesKnown, setStoriesKnown, storiesRef, comments, setComments, conversations, setConversations, activeConversationId, setActiveConversationId, convHasMore, setConvHasMore, groupHasMore, setGroupHasMore, visibleConversationIdRef, handleVisibleConversationChange, serverFriendIds, setServerFriendIds, groups, setGroups, groupMessages, setGroupMessages } = useCoreDataState();

  const { fetchGroups, handleCreateGroup, handleSendGroupMessage, handleEditGroupMessage, handleDeleteGroupMessageForEveryone, handleMarkGroupRead, handleUpdateGroup, handleAddGroupMembers, handleRemoveGroupMember } = useGroupActions({ isAuthenticated, authHeaders, setGroups, setGroupMessages, setGroupHasMore, setGroupReads, currentUser, t });


  const { fetchConversationsList, loadOlderConversationMessages, loadOlderGroupMessages } = useConversationLoaders({ setConversations, isAuthenticated, currentUser, conversations, setConvHasMore, groupMessages, setGroupMessages, setGroupHasMore });

  const { normalizeStoryLikesFromStorage, normalizeStoryFavoritesFromStorage, normalizeStoryViewsFromStorage, normalizeCommentLikesFromStorage } = useLikeNormalizers({ currentUser });

  useSocketEvents({ isAuthenticated, currentUser, socketRef, fetchConversationsList, setNotifications, setRealtimeToasts, setConversations, visibleConversationIdRef, authHeaders, setGroupMessages, setGroupReads, setGroups, setStories, refreshUsersData: (...a: Parameters<typeof refreshUsersData>) => refreshUsersData(...a), setActiveConversationId, setOnlineUserIds, setTypingUserIds, setRecordingUserIds, recordingTimeoutsRef, typingTimeoutsRef, setGroupRecording, groupRecordingTimeoutsRef, setGroupTyping, groupTypingTimeoutsRef, callManagerRef, setCallStatus, setCallPeer, setCallRemoteStream, allUsersRef, groupCallManagerRef, setGroupCallId, setGroupCallParticipants, setGroupCallInvite, tokenRestored });

  const { handleStartCall, handleStartGroupCall, acceptGroupCall, leaveGroupCall } = useCallControls({ callManagerRef, currentUser, t, callStatus, setCallPeer, groupCallManagerRef, groupCallInvite, groups, setGroupCallInvite, setGroupCallId, setGroupCallParticipants });

  const { isOffline, sessionExpired, setSessionExpired, sessionProbeAtRef, serverWaking, setServerWaking, pendingActions } = useNetworkStatus({ isAuthenticated, currentUser });

  // UI state variables
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  // Écrans différés préchargés en tâche de fond, après le démarrage.
  useEffect(() => { preloadLazyScreens(); }, []);
  const appFeatures = useFeatures();
  // Boutique : l'etat (solde, articles) appartient au compte connecte.
  useEffect(() => { clearShopState(); if (currentUser?.id) refreshShop(); }, [currentUser?.id]);
  const { authorCertification, authorActivity } = useAuthorStats({ isAuthenticated, currentUser, activeTab });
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

  const { favorites, setFavorites, likedStories, setLikedStories, currentlyReading, setCurrentlyReading, completedStories, setCompletedStories, readLater, setReadLater, readChapters, setReadChapters, lastReadProgress, setLastReadProgress } = useLibraryState({ currentUser });

  const [activeFilter, setActiveFilter] = useState<{ type: string; value: string } | null>(null);
  const [selectedStoryForReading, setSelectedStoryForReading] = useState<Story | null>(null);
  // Fiche d'oeuvre (synopsis + sommaire) affichee avant d'entrer dans le texte.
  const [selectedStoryForDetail, setSelectedStoryForDetail] = useState<Story | null>(null);
  // Chapitre choisi depuis la fiche (prioritaire sur la reprise sauvegardee).
  const [startChapterIndex, setStartChapterIndex] = useState<number | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [viewedUser, setViewedUser] = useState<User | null>(null);

  const { handleOpenDiscussion, closeViewedProfile, handleViewUserProfile, handleOpenNotification } = useProfileNavigation({ currentUser, setSelectedStoryForReading, setSelectedStoryForDetail, selectedStoryForDetail, setViewedUser, setActiveTab, conversations, setActiveConversationId, handleStartConversation: (...a: Parameters<typeof handleStartConversation>) => handleStartConversation(...a), t, viewedUser, authHeaders, setCurrentUser, setAllUsers, activeTab, allUsers, saveNotifications, notifications, isAuthenticated, openChatFromPush: (...a: Parameters<typeof openChatFromPush>) => openChatFromPush(...a), stories, handleSelectStoryForReading: (...a: Parameters<typeof handleSelectStoryForReading>) => handleSelectStoryForReading(...a), openCommentTarget: (target) => openCommentTarget(target) });

  const { darkMode, themeMode, setThemeMode } = useThemeMode();

  const { openSettingsRequest } = useOpenSettingsRequest({ setViewedUser, setSelectedStoryForReading, setSelectedStoryForDetail, setIsSidebarOpen, setActiveTab });

  useNativeBackButton({ isSidebarOpen, setIsSidebarOpen, selectedStoryForReading, setSelectedStoryForReading, setStartChapterIndex, selectedStoryForDetail, setSelectedStoryForDetail, viewedUser, closeViewedProfile, chatFullscreen, setChatFullscreen, setActiveConversationId, activeTab, setActiveTab });

  const { refreshUsersData, hydrateAccountData } = useAccountLoaders({ authHeaders, setAllUsers, setCurrentUser, setIsAuthenticated, currentUser, setNotifications, setFavorites, setLastReadProgress, mutateServer, setCurrentlyReading, setCompletedStories, setReadLater, setReadChapters, setServerFriendIds });

  const { lastRefreshRef, initLoadedLoggedInRef, refreshUserRef, normalizeFetchedStory, loadStoriesSummary, loadMyStoriesFull, loadComments, ensureStoryContent, storyContentError, setStoryContentError, readingNeedsContent } = useStoriesData({ currentUser, normalizeStoryViewsFromStorage, normalizeStoryFavoritesFromStorage, normalizeStoryLikesFromStorage, authHeaders, setStories, setStoriesKnown, setComments, normalizeCommentLikesFromStorage, storiesRef, setSelectedStoryForReading, selectedStoryForReading });

  useInitialDataLoad({ lastRefreshRef, initLoadedLoggedInRef, setTokenRestored, setServerWaking, refreshUsersData, hydrateAccountData, loadStoriesSummary, loadComments, fetchConversationsList });

  useActiveConversationMessages({ conversations, activeConversationId, authHeaders, setConversations, setConvHasMore });

  const { unreadMessagesTotal } = useSessionSync({ currentUser, isAuthenticatedRef, isAuthenticated, conversations, groups });

  const { openChatFromPush } = usePushNavigation({ setActiveTab, setActiveConversationId, setSelectedStoryForReading, isAuthenticated, currentUser });

  useDeepLinks({ isAuthenticated, currentUser, stories, setActiveTab, handleSelectStoryForReading: (...a: Parameters<typeof handleSelectStoryForReading>) => handleSelectStoryForReading(...a), authHeaders, t, normalizeFetchedStory, setGroups, handleViewUserProfile: (id: string) => handleViewUserProfile(id) });

  useFriendsRefresh({ activeTab, isAuthenticated, authHeaders, setServerFriendIds });

  const { profileRecoveryFailed, setProfileRecoveryFailed, setRecoveryNonce } = useProfileRecovery({ isAuthenticated, currentUser, setIsAuthenticated, authHeaders, setCurrentUser });

  const { readChapterIds } = usePersistenceEffects({ currentUser, favorites, groups, groupMessages, likedStories, currentlyReading, completedStories, readLater, readChapters, lastReadProgress, darkMode });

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

  const { handleUpdateProfile, handleCompleteSignup } = useProfileActions({ currentUser, allUsers, setCurrentUser, setAllUsers, activeTab, setActiveTab, isAuthenticated, t });

  const { handleUpdateAndVerifyUserStats } = useAchievementStats({ currentUser, setUnlockedToasts });

  const { handleFollowAuthor, handleBlockUser } = useSocialActions({ currentUser, isAuthenticated, t, setIsAuthenticated, setCurrentUser, allUsers, setAllUsers, createLocalNotification });

  const { handleToggleFavorite, handleToggleStoryLike, handleSetLibraryStatus, handleToggleCurrentlyReading, handleToggleCompletedStories, handleToggleReadLater, handleMarkChapterRead, handleChapterFullyRead } = useLibraryActions({ stories, selectedStoryForReading, currentUser, favorites, setFavorites, handleUpdateAndVerifyUserStats, setStories, setSelectedStoryForReading, isAuthenticated, createLocalNotification, t, likedStories, setLikedStories, setCurrentlyReading, setReadLater, setCompletedStories, currentlyReading, completedStories, readLater, setLastReadProgress, readChapters, setReadChapters });

  const { handleAddComment, handleLikeComment, handleAddReply, handleDeleteComment } = useCommentActions({ selectedStoryForReading, currentUser, setComments, isAuthenticated, createLocalNotification, t, handleUpdateAndVerifyUserStats, comments });

  const { refreshCurrentUser, handleGlobalRefresh } = useRefreshPlan({ setCurrentUser, setAllUsers, setStories, refreshUsersData, fetchConversationsList, fetchGroups, loadStoriesSummary, loadMyStoriesFull, loadComments, currentUser, hydrateAccountData, lastRefreshRef, isAuthenticated, refreshUserRef, initLoadedLoggedInRef, activeTab, isAuthenticatedRef });
  // Fiche d'œuvre : toujours la version la plus récente du récit (sinon une
  // fiche ouverte avant la fin du chargement gardait l'ancienne liste de
  // chapitres), et on recharge les récits à l'ouverture s'ils datent un peu.
  const detailStory = selectedStoryForDetail ? (stories.find((s) => s.id === selectedStoryForDetail.id) ?? selectedStoryForDetail) : null;
  useEffect(() => {
    if (!selectedStoryForDetail) return;
    const last = lastRefreshRef.current?.stories || 0;
    if (Date.now() - last < 60_000) return;
    lastRefreshRef.current = { ...lastRefreshRef.current, stories: Date.now() };
    loadStoriesSummary().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStoryForDetail?.id]);
  // Lecteur ouvert : un chapitre publié entre-temps apparaît dans le sommaire.
  useEffect(() => {
    if (!selectedStoryForReading) return;
    const fresh = stories.find((s) => s.id === selectedStoryForReading.id);
    if (!fresh) return;
    const known = new Set((selectedStoryForReading.chapters || []).map((c) => c.id));
    if (!(fresh.chapters || []).some((c) => !known.has(c.id))) return;
    // Texte complet déjà là : on le prend ; sinon le texte manquant est rechargé.
    setSelectedStoryForReading((cur) => (cur && cur.id === fresh.id ? (hasStoryContent(fresh) ? fresh : mergeStoriesKeepingContent([cur], [{ ...fresh, contentLoaded: false }])[0]) : cur));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stories]);

  const { fetchOrThrow, reportAuthorWriteFailure, handleCreateStory, handleUpdateStory, handleAddChapter, handleUpdateChapter, handleDeleteChapter, handleCreateTome, handleImportChapters, handleRenameTome, handleDeleteTome } = useAuthorActions({ t, handleUpdateAndVerifyUserStats, currentUser, setStories, refreshCurrentUser, stories, selectedStoryForReading, setSelectedStoryForReading });

  const { handleSendMessage, handleEditMessage, handleDeleteMessageForEveryone, handleDeleteConversation, handleRespondToMessageRequest, handleStartConversation } = useMessagingActions({ currentUser, setConversations, t, setActiveConversationId });

  const { handleToggleUserVerification, handleToggleUserFeatured, handleToggleStoryFeatured, handleBanUser, handleUnbanUser, handleDeleteStory, handleDismissFlag, handleDismissUserFlag } = useAdminActions({ allUsers, fetchOrThrow, setAllUsers, currentUser, setCurrentUser, setStories, reportAuthorWriteFailure, t, stories, comments, setComments, refreshCurrentUser });

  const { handleLogout: logoutSession } = useLogout({ setIsAuthenticated, setCurrentUser, setConversations, setGroupMessages, setGroups, setGroupReads, setNotifications, setRealtimeToasts, setOnlineUserIds, setTypingUserIds, setRecordingUserIds, setGroupTyping, setGroupRecording, typingTimeoutsRef, recordingTimeoutsRef, groupTypingTimeoutsRef, groupRecordingTimeoutsRef });
  // Deconnexion : on repart TOUJOURS sur l'accueil, sans rien d'ouvert, pour
  // que le compte suivant ne retombe pas sur la page du precedent.
  const handleLogout = () => {
    logoutSession();
    setActiveTab('home');
    setSelectedStoryForReading(null);
    setSelectedStoryForDetail(null);
    setViewedUser(null);
    setIsSidebarOpen(false);
  };

  useFetchInterceptor({ isAuthenticatedRef, sessionProbeAtRef, setSessionExpired });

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

  const { myRatings, handleRateStory, handleSelectStoryForReading } = useStoryViewing({ stories, selectedStoryForReading, currentUser, setStories, setSelectedStoryForReading, t, setSelectedStoryForDetail });
  const chapterLabelFor = useCallback((n: AppNotification) =>
    notificationChapterLabel(n, stories, (num) => t('notifications:chapterLabel', { n: num })), [stories, t]);
  const { commentTarget, openCommentTarget } = useCommentTargetNavigation({ stories, selectedStoryForReading, setStartChapterIndex, setSelectedStoryForDetail, handleSelectStoryForReading });

  return (
    <div className={`min-h-screen w-full flex flex-col items-center justify-start font-sans transition-colors duration-300 select-none ${
      darkMode 
        ? 'dark text-white bg-[#14100D]' 
        : 'text-[#1F2937] bg-[#F3F4F6]'
    }`}>
      
      {/* Background ambient lighting blur spots (desktop only) */}
      <div className="hidden md:block absolute left-0 top-0 w-96 h-96 rounded-full bg-[#7C3AED]/5 blur-3xl pointer-events-none" />
      <div className="hidden md:block absolute right-0 bottom-0 w-96 h-96 rounded-full bg-[#7C3AED]/5 blur-3xl pointer-events-none" />

      <StatusBanners
        isOffline={isOffline}
        pendingActions={pendingActions}
        serverWaking={serverWaking}
        showSessionExpired={sessionExpired && isAuthenticated}
        onReconnect={() => { setSessionExpired(false); handleLogout(); }}
      />

      {/* Bandeau d'installation PWA (web uniquement, masqué si déjà installée). */}
      <InstallPrompt />
      {/* Invitation a activer les notifications (web/PWA), une fois par personne. */}
      <NotificationPrompt active={isAuthenticated && !!currentUser && !selectedStoryForReading} />
      <BugReportSheet />
      <UserGuide />
      <ConfirmHost />
      {currentUser && <MonthlyRecap username={currentUser.username} />}
      {currentUser && <ShopView key={currentUser.id} userId={currentUser.id} initial={(currentUser.username || 'P').slice(0, 1).toUpperCase()} />}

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
          <ProfileLoadingScreen
            profileRecoveryFailed={profileRecoveryFailed}
            onRetry={() => { setProfileRecoveryFailed(false); setRecoveryNonce((n) => n + 1); }}
            onReconnect={() => {
              localStorage.removeItem('plume_is_logged_in');
              localStorage.removeItem('plume_current_user');
              setAuthToken(null);
              setIsAuthenticated(false);
            }}
          />
        ) : (
          <div className="flex flex-col flex-1 min-h-screen">
            {/* Barre de navigation SUPERIEURE (facon site web) — DESKTOP (>= lg).
                Masquee pendant lecture / chat plein ecran. */}
            {!chatFullscreen && !selectedStoryForReading && (
              <TopNav
                chapterLabelFor={chapterLabelFor}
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
              chapterLabelFor={chapterLabelFor}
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
                <PlumeLoader label={t('common:loading')} cards />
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
                    <PlumeLoader label={t('reader.loadingContent')} />
                  )}
                </div>
              ) : selectedStoryForReading ? (
                <ReadingView
                  key={`${selectedStoryForReading.id}:${commentTarget?.nonce ?? 0}`}
                  story={selectedStoryForReading}
                  initialChapterIndex={startChapterIndex ?? undefined}
                  focusComment={commentTarget && commentTarget.storyId === selectedStoryForReading.id ? commentTarget : null}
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
              ) : detailStory ? (
                /* FICHE D'ŒUVRE : synopsis + sommaire, avant d'entrer dans le texte. */
                <StoryDetailView
                  key={detailStory.id}
                  story={detailStory}
                  currentUser={currentUser!}
                  onBack={() => setSelectedStoryForDetail(null)}
                  onViewProfile={handleViewUserProfile}
                  isFavorited={favorites.includes(selectedStoryForDetail.id)}
                  onToggleFavorite={handleToggleFavorite}
                  readChapters={readChapterIds}
                  author={allUsers.find((u) => u.id === selectedStoryForDetail.authorId) ?? null}
                  authorStoriesCount={stories.filter((s) => s.authorId === selectedStoryForDetail.authorId && s.status === 'Publié').length}
                  onStartReading={(chapterIndex) => {
                    setStartChapterIndex(chapterIndex);
                    handleSelectStoryForReading(selectedStoryForDetail, { force: true });
                  }}
                />
              ) : (
                /* STANDARD DIRECT VIEW SWITCHERS */
                <>
                  {activeTab === 'home' && <AnnouncementBanner />}
                  {activeTab === 'home' && (
                    <HomeView
                      currentUser={currentUser!}
                      allUsers={allUsers}
                      stories={allowedStories}
                      isLoading={!storiesKnown}
                      favorites={favorites}
                      readChapters={readChapterIds}
                      lastReadProgress={lastReadProgress}
                      onSelectStory={handleSelectStoryForReading}
                      onOpenStoryDetail={(story) => {
                        setSelectedStoryForReading(null);
                        setSelectedStoryForDetail(stories.find((s) => s.id === story.id) || story);
                      }}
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

                  {activeTab === 'challenges' && currentUser && <ChallengesView />}

                  {activeTab === 'achievements' && (
                    <AchievementsView currentUser={currentUser} stories={allowedStories} authorActivity={authorActivity} />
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
                      onPreviewChapter={(story, chapterId) => {
                        const idx = (story.chapters || []).findIndex((c) => c.id === chapterId);
                        setStartChapterIndex(idx >= 0 ? idx : 0);
                        handleSelectStoryForReading(story, { force: true });
                      }}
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
                      key={currentUser!.id}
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
        {appFeatures.calls && <Suspense fallback={null}><CallOverlay
          status={callStatus}
          peer={callPeer}
          remoteStream={callRemoteStream}
          onAccept={() => callManagerRef.current?.accept()}
          onReject={() => callManagerRef.current?.reject()}
          onHangup={() => callManagerRef.current?.end()}
          onToggleMute={() => callManagerRef.current?.toggleMute() ?? false}
          onToggleNoise={(on) => { callManagerRef.current?.setNoiseReduction(on); }}
        /></Suspense>}

        {/* APPEL DE GROUPE — surcouche (invitation + appel en cours) */}
        {currentUser && appFeatures.calls && (
          <Suspense fallback={null}><GroupCallOverlay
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
          /></Suspense>
        )}

        {isAuthenticated && currentUser && <><ReportSheet /><ModerationNotice userId={currentUser.id} /></>}
        <ToastStack
          realtimeToasts={realtimeToasts}
          appToasts={appToasts}
          unlockedToasts={unlockedToasts}
          onDismissRealtime={(id) => setRealtimeToasts((prev) => prev.filter((item) => item.id !== id))}
          onDismissApp={(id) => setAppToasts((prev) => prev.filter((x) => x.id !== id))}
          onDismissUnlocked={(id) => setUnlockedToasts((prev) => prev.filter((x) => x.id !== id))}
        />

      </div>
    </div>
  );
}

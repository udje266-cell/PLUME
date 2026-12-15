/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import UserFrame from './UserFrame';
import React, { useState, useEffect } from 'react';
import { 
  Home, 
  Search, 
  PenTool, 
  MessageSquare, 
  User as UserIcon, 
  Menu, 
  Sun, 
  Moon, 
  ShieldCheck,
  Wifi,
  Battery,
  Signal,
  Bell,
  Heart,
  MessageCircle,
  Users,
  Send,
  Star,
  Trophy,
  Feather, LibraryBig, BookOpen
} from 'lucide-react';
import { User, UserRole, AppNotification } from '../types';
import { notificationText } from '../utils/notificationText';
import HeaderLogo from './HeaderLogo';
import { VerifiedBadge } from './VerifiedBadge';
import { showToast } from '../utils/native';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../i18n/format';
import { publishMenuContext, MENU_EVENTS, type MenuTab } from './lateralMenu/menuBridge';
import { refreshChallengeBadge, useChallengeBadge } from '../utils/challengeBadge';

interface MainNavigationProps {
  /** Notification de commentaire : « Chapitre 3 · Titre » (null sinon). */
  chapterLabelFor?: (n: AppNotification) => string | null;
  activeTab: 'home' | 'explore' | 'library' | 'write' | 'messages' | 'profile' | 'admin' | 'achievements' | 'challenges';
  onChangeTab: (tab: 'home' | 'explore' | 'library' | 'write' | 'messages' | 'profile' | 'admin' | 'achievements' | 'challenges') => void;
  currentUser: User;
  onOpenSidebar: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  notifications?: AppNotification[];
  onMarkNotificationsRead?: (type?: AppNotification['type'] | AppNotification['type'][] | 'all') => void;
  onOpenNotification?: (notification: AppNotification) => void;
  unreadMessagesCount?: number;
}

/** Règle unique « peut écrire » (barres du haut/bas et volet latéral). */
export function canUserWrite(user?: { role?: string } | null): boolean {
  return user?.role === 'Auteur' || user?.role === 'Administrateur';
}

const NOTIF_AUTO_READ_MS = 1200;

export default function MainNavigation({
  chapterLabelFor,
  activeTab,
  onChangeTab,
  currentUser,
  onOpenSidebar,
  darkMode,
  onToggleDarkMode,
  notifications = [],
  onMarkNotificationsRead,
  onOpenNotification,
  unreadMessagesCount = 0,
}: MainNavigationProps) {

  const { t } = useTranslation('nav');
  const canWrite = canUserWrite(currentUser);
  const isAdmin = currentUser.role === 'Administrateur';
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [activeNotificationTab, setActiveNotificationTab] = useState<string>('all');

  // Catégories alignées sur les vrais types de notifications du serveur.
  const NOTIF_CATEGORIES: { id: string; label: string; types: AppNotification['type'][] | null }[] = [
    { id: 'all', label: t('notifications.cat.all'), types: null },
    { id: 'social', label: t('notifications.cat.social'), types: ['follow', 'friend'] },
    { id: 'comment', label: t('notifications.cat.comment'), types: ['comment'] },
    { id: 'reaction', label: t('notifications.cat.reaction'), types: ['like', 'favorite'] },
    { id: 'message', label: t('notifications.cat.message'), types: ['message'] },
  ];

  const unreadCount = notifications.filter((notification) => !notification.read).length;

  // Pont vers le volet lateral (rendu par App sans ces props).
  // Ouverture du menu lateral depuis un ecran sans en-tete (profil immersif).
  useEffect(() => {
    const open = () => onOpenSidebar();
    window.addEventListener('plume:open-sidebar', open);
    return () => window.removeEventListener('plume:open-sidebar', open);
  }, [onOpenSidebar]);

  // Defis reussis a encaisser : verifie a l'ouverture et quand on revient sur l'appli.
  const readyChallenges = useChallengeBadge();
  useEffect(() => {
    refreshChallengeBadge(true);
    const onVisible = () => { if (document.visibilityState === 'visible') refreshChallengeBadge(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [currentUser.id]);

  useEffect(() => {
    publishMenuContext({
      activeTab,
      darkMode,
      unreadMessages: unreadMessagesCount,
      unreadNotifications: unreadCount,
      user: {
        id: currentUser.id,
        username: currentUser.username,
        avatar: currentUser.avatar,
        role: currentUser.role,
        isVerified: currentUser.isVerified,
        followersCount: currentUser.followers?.length ?? 0,
        followingCount: currentUser.following?.length ?? 0,
      },
    });
  }, [activeTab, darkMode, unreadMessagesCount, unreadCount, currentUser]);

  useEffect(() => {
    const onNavigate = (e: Event) => {
      const tab = (e as CustomEvent<{ tab?: MenuTab }>).detail?.tab;
      if (tab) onChangeTab(tab);
    };
    const onTheme = () => onToggleDarkMode();
    const onNotifs = () => setIsNotificationsOpen(true);
    window.addEventListener(MENU_EVENTS.navigate, onNavigate);
    window.addEventListener(MENU_EVENTS.toggleTheme, onTheme);
    window.addEventListener(MENU_EVENTS.openNotifications, onNotifs);
    return () => {
      window.removeEventListener(MENU_EVENTS.navigate, onNavigate);
      window.removeEventListener(MENU_EVENTS.toggleTheme, onTheme);
      window.removeEventListener(MENU_EVENTS.openNotifications, onNotifs);
    };
  }, [onChangeTab, onToggleDarkMode]);
  // Ouvrir le panneau = notifications LUES (court delai : on voit encore
  // lesquelles etaient nouvelles au moment de l'ouverture).
  const markReadRef = React.useRef(onMarkNotificationsRead);
  markReadRef.current = onMarkNotificationsRead;
  useEffect(() => {
    if (!isNotificationsOpen) return;
    const id = window.setTimeout(() => markReadRef.current?.('all'), NOTIF_AUTO_READ_MS);
    return () => window.clearTimeout(id);
  }, [isNotificationsOpen]);
  const countFor = (types: AppNotification['type'][] | null) =>
    types ? notifications.filter((n) => types.includes(n.type)).length : notifications.length;

  const activeCategory = NOTIF_CATEGORIES.find((c) => c.id === activeNotificationTab) || NOTIF_CATEGORIES[0];
  const getVisibleNotifications = () =>
    activeCategory.types ? notifications.filter((n) => activeCategory.types!.includes(n.type)) : notifications;

  const notifIcon = (t: AppNotification['type']) =>
    t === 'follow' || t === 'friend' ? Users : t === 'comment' ? MessageCircle : t === 'message' ? Send : t === 'favorite' ? Star : Heart;
  const notifColor = (t: AppNotification['type']) =>
    t === 'like' ? 'text-[#9B78EA]' : t === 'favorite' ? 'text-[#C99A00]' : t === 'message' ? 'text-[#6B5A48] dark:text-[#B8A992]' : 'text-[#7C3AED] dark:text-[#B9A2F1]';

  const formatNotificationDate = (dateValue: string) => {
    return formatDate(dateValue, {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Barre du bas : Accueil · Bibliothèque · [Écrire centré] · Message · Profil.
  // L'« Explorer » est devenu la « Bibliothèque », ouverte depuis la barre de
  // recherche de l'accueil (plus dans la barre du bas). Le bouton central
  // « Écrire » est mis en avant (rond surélevé).
  const leftTabs: { id: any; label: string; aria?: string; icon: React.ReactNode }[] = [
    { id: 'home' as const, label: t('tabs.home'), icon: <Home className="w-5 h-5" fill={activeTab === 'home' ? 'currentColor' : 'none'} /> },
    { id: 'library' as const, label: t('tabs.library'), aria: t('tabs.libraryFull'), icon: <BookOpen className="w-5 h-5" fill={activeTab === 'library' ? 'currentColor' : 'none'} /> },
  ];
  const rightTabs = [
    { id: 'messages' as const, label: t('tabs.messages'), icon: <MessageSquare className="w-5 h-5" /> },
    { id: 'profile' as const, label: t('tabs.profile'), icon: <UserIcon className="w-5 h-5" /> },
    ...(isAdmin ? [{ id: 'admin' as const, label: t('tabs.admin'), icon: <ShieldCheck className="w-5 h-5" /> }] : []),
  ];

  const renderTab = (tab: { id: any; label: string; aria?: string; icon: React.ReactNode }) => {
    const isSelected = activeTab === tab.id;
    return (
      <button
        key={tab.id}
        id={`nav-tab-${tab.id}`}
        onClick={() => onChangeTab(tab.id)}
        aria-label={tab.aria}
        className={`relative flex flex-1 flex-col items-center justify-center min-w-0 max-w-[76px] min-h-[44px] p-1.5 focus:outline-none transition-all cursor-pointer ${
          isSelected ? 'text-[#7C3AED] dark:text-[#B9A2F1]' : 'text-[#6B5A48] hover:text-[#241A14] dark:text-[#B8A992] dark:hover:text-[#F1E8DA]'
        }`}
      >
        <div className={`relative flex items-center justify-center w-12 h-8 rounded-full transition-colors ${isSelected ? 'bg-[#EBE4FB] text-[#6A2FCF] dark:bg-[#5626A8]/45 dark:text-[#D7C9F7]' : ''}`}>
          {tab.icon}
          {tab.id === 'messages' && unreadMessagesCount > 0 && (
            <span className="absolute -top-1.5 -end-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#7C3AED] text-white text-[11px] font-black flex items-center justify-center border border-[#FAF8FD] dark:border-[#14100D]">
              {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
            </span>
          )}
        </div>
        <span className={`mt-1 whitespace-nowrap font-sans text-[10.5px] leading-none tracking-[-0.01em] ${isSelected ? 'font-extrabold' : 'font-medium'}`}>{tab.label}</span>
        {isSelected && (
          <span className="sr-only">{t('tabs.activeTab')}</span>
        )}
      </button>
    );
  };

  return (
    <div className="w-full flex flex-col z-30 select-none lg:hidden">
      
      {/* TOP ACTIONS APP HEADER — fond OPAQUE qui remonte jusqu'en haut de
          l'ecran (integre la barre systeme) : un seul bloc continu avec le corps,
          sans bande separee ni transparence qui se superpose. */}
      {/* Profil : page immersive (banniere jusqu'en haut), sans en-tete. */}
      {activeTab !== 'profile' && (<>
      <header className="relative w-full bg-[#FAF8FD] dark:bg-[#14100D] transition-colors pb-1 px-[18px]" style={{ paddingTop: 'calc(0.375rem + env(safe-area-inset-top))' }}>
        <div className="flex items-center justify-between">
          
          <div className="flex items-center gap-1">
            <button id="sidebar-toggle-btn" onClick={onOpenSidebar} aria-label={t('header.openMenu')} className="relative h-11 w-11 -ms-2 flex items-center justify-center rounded-full text-[#5C4F44] dark:text-[#B8A992] hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814]"><Menu className="h-5 w-5" />{readyChallenges > 0 && <span aria-hidden className="absolute top-2 end-2 w-2.5 h-2.5 rounded-full bg-[#7C3AED] dark:bg-[#B9A2F1] ring-2 ring-[#FAF8FD] dark:ring-[#14100D]" />}</button>
            <button aria-label={t('header.homeLogo')} onClick={() => onChangeTab('home')} className="h-11 w-[104px] flex items-center shrink-0">
              <HeaderLogo />
            </button>
          </div>

          {/* Right: Theme Toggle or Mini Avatar */}
          <div className="flex items-center gap-1">
            <button
               id="theme-toggle-btn"
              onClick={onToggleDarkMode}
              className="h-11 w-11 flex items-center justify-center rounded-full text-[#5C4F44] hover:text-[#6A2FCF] dark:text-[#B8A992] dark:hover:text-[#D7C9F7] hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814] transition-all active:scale-95 duration-200 outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] cursor-pointer"
              aria-label={darkMode ? t('header.lightMode') : t('header.darkMode')}
              title={darkMode ? t('header.lightMode') : t('header.darkMode')}
            >
              <div className="transition-transform duration-500 hover:rotate-45">
                {darkMode ? <Sun className="w-[21px] h-[21px] text-[#D7C9F7]" /> : <Moon className="w-[21px] h-[21px] text-[#5C4F44]" />}
              </div>
            </button>

            <div className="relative">
              <button
                id="notifications-bell-btn"
                onClick={() => setIsNotificationsOpen((open) => !open)}
                aria-label={unreadCount > 0 ? t('notifications.unread', { count: unreadCount }) : t('notifications.title')}
                aria-expanded={isNotificationsOpen}
                className="relative h-11 w-11 flex items-center justify-center rounded-full text-[#5C4F44] hover:text-[#6A2FCF] dark:text-[#B8A992] dark:hover:text-[#D7C9F7] hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814] transition-all active:scale-95 duration-200 outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] cursor-pointer"
                title={t('notifications.title')}
              >
                <Bell className="w-[21px] h-[21px]" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#7C3AED] text-white text-[11px] font-black flex items-center justify-center border border-white dark:border-[#14100D]">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {isNotificationsOpen && (
                <>
                  {/* Fond cliquable : ferme le panneau en touchant n'importe où à l'écran. */}
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsNotificationsOpen(false)}
                    aria-hidden="true"
                  />
                <div className="fixed inset-x-3 top-[calc(3.5rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:end-0 sm:top-11 sm:w-[22rem] bg-[#FAF8FD] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[22px] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none z-50 overflow-hidden animate-fade-in">
                  <div className="px-4 pt-4 pb-2 flex items-end justify-between">
                    <div>
                      <h3 className="font-serif text-[22px] font-bold leading-none tracking-[-0.03em]">{t('notifications.title')}</h3>
                      <p className="plume-hand -rotate-1 mt-1 text-[18px] leading-none text-[#9B78EA]">{t('notifications.subtitle')}</p>
                    </div>
                    <button
                      onClick={() => onMarkNotificationsRead?.('all')}
                      className="min-h-[44px] px-1 text-[13px] font-bold text-[#7C3AED] dark:text-[#B9A2F1] underline underline-offset-4"
                    >
                      {t('notifications.markAllRead')}
                    </button>
                  </div>

                  <div className="flex gap-1.5 overflow-x-auto px-3 pb-3 scrollbar-none border-b-[1.5px] border-dashed border-[#D7C9F7] dark:border-[#3A2F27]">
                    {NOTIF_CATEGORIES.map((cat) => {
                      const count = countFor(cat.types);
                      return (
                        <button
                          key={cat.id}
                          onClick={() => {
                            setActiveNotificationTab(cat.id);
                          }}
                          className={`shrink-0 min-h-[44px] px-3 rounded-full border-[1.5px] text-[13px] font-bold transition ${
                            activeNotificationTab === cat.id
                              ? 'bg-[#7C3AED] text-[#FAF8FD] border-[#ECE7F3]'
                              : 'bg-[#F5F2FD] text-[#241A14] border-transparent hover:border-[#ECE7F3] dark:bg-[#1E1814] dark:text-[#F1E8DA]'
                          }`}
                        >
                          {cat.label}
                          {count > 0 && <span className="ms-1 opacity-75">{count}</span>}
                        </button>
                      );
                    })}
                  </div>

                  <div className="max-h-80 overflow-y-auto scrollbar-none">
                    {getVisibleNotifications().length === 0 ? (
                      <div className="py-10 px-4 text-center text-[#6B5A48] dark:text-[#B8A992]">
                        <Bell className="w-8 h-8 mx-auto mb-2 -rotate-12 text-[#7C3AED] dark:text-[#B9A2F1]" />
                        <p className="font-serif text-[16px] font-bold">{t('notifications.empty')}</p>
                      </div>
                    ) : (
                      getVisibleNotifications().map((notification) => {
                        const Icon = notifIcon(notification.type);
                        return (
                          <button
                            key={notification.id}
                            onClick={() => {
                              onOpenNotification?.(notification);
                              setIsNotificationsOpen(false);
                            }}
                            className={`relative w-full px-4 py-3 border-b border-[#ECE7F3] dark:border-[#3A2F27] flex gap-3 text-start cursor-pointer hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814] transition ${
                              notification.read ? 'bg-transparent' : 'bg-[#EBE4FB] dark:bg-[#2A2140] shadow-[inset_4px_0_0_#7C3AED] rtl:shadow-[inset_-4px_0_0_#7C3AED]'
                            }`}
                          >
                            {notification.actorAvatar ? (
                              <UserFrame userId={notification.actorId}>
                                <img
                                src={notification.actorAvatar}
                                alt={notification.actorName}
                                className="w-10 h-10 rounded-full object-cover border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] shrink-0"
                                referrerPolicy="no-referrer"
                              />
                              </UserFrame>
                            ) : (
                              <span aria-hidden="true" className="w-10 h-10 rounded-full bg-[#EBE4FB] text-[#5626A8] dark:bg-[#5626A8]/40 dark:text-[#D7C9F7] flex items-center justify-center font-bold shrink-0">
                                {(notification.actorName || '?').charAt(0).toUpperCase()}
                              </span>
                            )}
                            {!notification.read && <span className="sr-only">{t('notifications.unreadItem')}</span>}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-[14px] font-bold text-[#241A14] dark:text-[#F1E8DA] leading-snug">
                                  {notificationText(notification).title}
                                </p>
                                <Icon className={`w-4 h-4 shrink-0 ${notifColor(notification.type)}`} />
                              </div>
                              <p className="mt-0.5 text-[13px] text-[#6B5A48] dark:text-[#B8A992] leading-snug line-clamp-2">
                                {notificationText(notification).message}
                              </p>
                              {chapterLabelFor?.(notification) && (
                                <p className="mt-1 text-[12px] font-bold text-[#7C3AED] dark:text-[#C4B5FD] line-clamp-1">{chapterLabelFor(notification)}</p>
                              )}
                              {notification.excerpt && (
                                <p className="mt-1 font-serif text-[13px] italic text-[#6B5A48] dark:text-[#B8A992] line-clamp-1">“{notification.excerpt}”</p>
                              )}
                              <p className="mt-1 text-[11px] text-[#6B5A48] dark:text-[#B8A992]">
                                {formatNotificationDate(notification.createdAt)}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
                </>
              )}
            </div>

            <button aria-label={t('header.myProfile')} onClick={() => onChangeTab('profile')} className="relative ms-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
              <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#EBE4FB] dark:bg-[#5626A8]/40 ring-2 ring-[#D7C9F7] dark:ring-[#5626A8] ring-offset-1 ring-offset-[#FAF8FD] dark:ring-offset-[#14100D]">
              {currentUser.avatar ? <UserFrame userId={currentUser.id} className="h-full w-full"><img src={currentUser.avatar} alt={currentUser.username} className="h-full w-full rounded-full object-cover" referrerPolicy="no-referrer" /></UserFrame> : <span className="text-sm font-bold text-[#5626A8] dark:text-[#D7C9F7]">{currentUser.username.charAt(0).toUpperCase()}</span>}
              </span>
              {currentUser.isVerified && <span className="absolute -bottom-1 -end-1 rounded-full bg-white dark:bg-[#14100D]"><VerifiedBadge size="xs" /></span>}
            </button>
          </div>

        </div>
      </header>
      </>)}

      {/* STICKY BOTTOM TAB NAVIGATION BAR (Écrire centré et surélevé) */}
      <nav id="plume-bottom-nav" className="fixed md:absolute lg:hidden bottom-0 inset-x-0 bg-[#FAF8FD] dark:bg-[#14100D] border-t border-[#ECE7F3] dark:border-[#3A2F27] pb-3 pt-2 px-1.5 z-40 shadow-[0_-4px_20px_rgba(124,58,237,0.06)] transition-colors" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="mx-auto flex max-w-md items-end justify-around">
          {leftTabs.map((tab) => renderTab(tab))}

          {/* Bouton central « Écrire » mis en avant. Pour un Lecteur, il invite à
              passer Auteur (redirection gérée en amont si besoin). */}
          <button
            id="nav-tab-write"
            onClick={() => {
              if (canWrite || isAdmin) { onChangeTab('write'); return; }
              // Un Lecteur ne peut pas ecrire : on l'explique au lieu de le rediriger
              // silencieusement vers son profil.
              showToast(t('writeReaderToast'));
              onChangeTab('profile');
            }}
            className="relative -mt-7 flex flex-1 max-w-[76px] flex-col items-center focus:outline-none cursor-pointer"
            aria-label={t('tabs.write')}
          >
            <span className={`w-14 h-14 rounded-full flex items-center justify-center shadow-[0_6px_18px_rgba(124,58,237,0.28)] ring-4 ring-[#FAF8FD] dark:ring-[#14100D] transition-transform active:scale-95 ${
              activeTab === 'write' ? 'bg-[#7C3AED]' : 'bg-[#9B78EA]'
            }`}>
              <img src="/feather-white.png" alt="" className="w-8 h-8 object-contain" draggable={false} />
            </span>
            <span className={`mt-1 whitespace-nowrap text-[10.5px] leading-none tracking-[-0.01em] ${activeTab === 'write' ? 'text-[#7C3AED] dark:text-[#B9A2F1] font-extrabold' : 'text-[#6B5A48] dark:text-[#B8A992] font-medium'}`}>{t('tabs.write')}</span>
          </button>

          {rightTabs.map((tab) => renderTab(tab))}
        </div>
      </nav>

    </div>
  );
}

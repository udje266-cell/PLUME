/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Barre de navigation SUPERIEURE horizontale — style « site web » (facon
 * Wattpad), visible uniquement sur grand ecran (>= lg). Sur mobile, elle est
 * masquee (hidden) et c'est MainNavigation (en-tete + barre du bas) qui gere.
 * Reprend le DESIGN (structure top-bar) mais garde l'identite PLUME (violet).
 */

import UserFrame from './UserFrame';
import React, { useState, useEffect, useRef } from 'react';
import { Home, Compass, PenTool, MessageSquare, Trophy, ShieldCheck, Search, Bell, Sun, Moon, LibraryBig } from 'lucide-react';
import { User, AppNotification } from '../types';
import { notificationText } from '../utils/notificationText';
import HeaderLogo from './HeaderLogo';
import { VerifiedBadge } from './VerifiedBadge';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../i18n/format';
import { canUserWrite } from './MainNavigation';

type Tab = 'home' | 'explore' | 'library' | 'write' | 'messages' | 'profile' | 'admin' | 'achievements' | 'challenges';

interface TopNavProps {
  /** Notification de commentaire : « Chapitre 3 · Titre » (null sinon). */
  chapterLabelFor?: (n: AppNotification) => string | null;
  activeTab: Tab;
  onChangeTab: (tab: Tab) => void;
  currentUser: User;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  unreadMessagesCount?: number;
  notifications?: AppNotification[];
  onMarkNotificationsRead?: (type?: AppNotification['type'] | AppNotification['type'][] | 'all') => void;
  onOpenNotification?: (n: AppNotification) => void;
}

export default function TopNav({
  chapterLabelFor,
  activeTab,
  onChangeTab,
  currentUser,
  darkMode,
  onToggleDarkMode,
  unreadMessagesCount = 0,
  notifications = [],
  onMarkNotificationsRead,
  onOpenNotification,
}: TopNavProps) {
  const { t } = useTranslation('misc');
  const canWrite = canUserWrite(currentUser);
  const isAdmin = currentUser.role === 'Administrateur';
  const [notifOpen, setNotifOpen] = useState(false);
  // Ouvrir le panneau = notifications LUES (apres un court delai).
  const markReadRef = useRef(onMarkNotificationsRead);
  markReadRef.current = onMarkNotificationsRead;
  useEffect(() => {
    if (!notifOpen) return;
    const id = window.setTimeout(() => markReadRef.current?.('all'), 1200);
    return () => window.clearTimeout(id);
  }, [notifOpen]);
  const notifRef = useRef<HTMLDivElement>(null);

  const unreadNotifs = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!notifOpen) return;
    const onClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [notifOpen]);

  const links: { id: Tab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'home', label: t('topNav.home'), icon: <Home className="w-4 h-4" /> },
    { id: 'library', label: t('topNav.library'), icon: <LibraryBig className="w-4 h-4" /> },
    { id: 'explore', label: t('topNav.explore'), icon: <Compass className="w-4 h-4" /> },
    ...((canWrite || isAdmin) ? [{ id: 'write' as Tab, label: t('topNav.write'), icon: <PenTool className="w-4 h-4" /> }] : []),
    { id: 'messages', label: t('topNav.messages'), icon: <MessageSquare className="w-4 h-4" />, badge: unreadMessagesCount },
    { id: 'achievements', label: t('topNav.achievements'), icon: <Trophy className="w-4 h-4" /> },
    ...(isAdmin ? [{ id: 'admin' as Tab, label: t('topNav.admin'), icon: <ShieldCheck className="w-4 h-4" /> }] : []),
  ];

  const go = (tab: Tab) => {
    if (tab === 'write' && !canWrite && !isAdmin) {
      alert(t('topNav.becomeAuthorAlert'));
      onChangeTab('profile');
      return;
    }
    onChangeTab(tab);
  };

  const fmtDate = (raw?: string) => {
    if (!raw) return '';
    return formatDate(raw, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <header className="hidden lg:flex sticky top-0 z-40 h-16 items-center border-b border-[#ECE7F3] dark:border-[#3A2F27]/15 bg-white/95 dark:bg-[#14100D] backdrop-blur-md">
      <div className="w-full max-w-none mx-auto px-6 lg:px-10 xl:px-16 flex items-center gap-6">
        {/* Logo */}
        <button onClick={() => go('home')} className="shrink-0 h-11 flex items-center cursor-pointer" aria-label={t('topNav.home')}>
          <HeaderLogo />
        </button>

        {/* Liens de navigation */}
        <nav className="flex items-center gap-1">
          {links.map((l) => {
            const active = activeTab === l.id;
            return (
              <button
                key={l.id}
                id={`topnav-${l.id}`}
                onClick={() => go(l.id)}
                className={`relative flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                  active
                    ? 'text-[#7C3AED] dark:text-[#B9A2F1]'
                    : 'text-[#3A2F27] dark:text-[#EDE6DC] hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] hover:bg-[#7C3AED]/5'
                }`}
              >
                <span className="relative">
                  {l.icon}
                  {!!l.badge && l.badge > 0 && (
                    <span className="absolute -top-1.5 -end-2 min-w-[15px] h-3.5 px-0.5 rounded-full bg-[#7C3AED] text-white text-[11px] font-bold flex items-center justify-center border border-white dark:border-black">
                      {l.badge > 9 ? '9+' : l.badge}
                    </span>
                  )}
                </span>
                <span>{l.label}</span>
                {active && <span className="absolute -bottom-[9px] inset-x-2 h-0.5 rounded-full bg-[#7C3AED] dark:bg-[#B9A2F1]" />}
              </button>
            );
          })}
        </nav>

        {/* Recherche (redirige vers Parcourir) */}
        <button
          onClick={() => go('explore')}
          className="ms-auto hidden xl:flex items-center gap-2 w-64 px-3.5 py-2 rounded-full bg-[#FAF8FD] dark:bg-[#1E1814] text-[#8A7A6A] hover:bg-[#F5F2FD] dark:hover:bg-zinc-850 transition text-start cursor-text"
        >
          <Search className="w-4 h-4 shrink-0" />
          <span className="text-xs truncate">{t('topNav.searchPlaceholder')}</span>
        </button>

        {/* Actions droite */}
        <div className="flex items-center gap-1 ms-auto xl:ms-2 shrink-0">
          <button onClick={() => go('explore')} className="xl:hidden p-2 rounded-full text-[#6B5A48] hover:bg-[#7C3AED]/10 hover:text-[#7C3AED] transition" aria-label={t('topNav.search')}>
            <Search className="w-5 h-5" />
          </button>

          <button onClick={onToggleDarkMode} className="p-2 rounded-full text-[#6B5A48] hover:bg-[#7C3AED]/10 hover:text-[#7C3AED] transition" aria-label={t('topNav.theme')}>
            {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>

          {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => { setNotifOpen((v) => !v); if (!notifOpen) onMarkNotificationsRead?.('all'); }}
              className="relative p-2 rounded-full text-[#6B5A48] hover:bg-[#7C3AED]/10 hover:text-[#7C3AED] transition"
              aria-label={t('topNav.notifications')}
            >
              <Bell className="w-5 h-5" />
              {unreadNotifs > 0 && (
                <span className="absolute top-1 end-1 min-w-[15px] h-3.5 px-0.5 rounded-full bg-[#7C3AED] text-white text-[11px] font-bold flex items-center justify-center border border-white dark:border-black">
                  {unreadNotifs > 9 ? '9+' : unreadNotifs}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute end-0 mt-2 w-80 max-h-[70vh] overflow-y-auto bg-white dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27]/20 rounded-2xl shadow-[0_4px_16px_rgba(124,58,237,0.12)] z-50">
                <div className="px-4 py-3 border-b border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-between sticky top-0 bg-white dark:bg-[#1E1814]">
                  <span className="text-xs font-bold text-[#3A2F27] dark:text-[#EDE6DC]">{t('topNav.notifications')}</span>
                  <button onClick={() => onMarkNotificationsRead?.('all')} className="text-[11px] font-bold text-[#7C3AED] hover:text-[#7C3AED]">{t('topNav.markAllRead')}</button>
                </div>
                {notifications.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#8A7A6A]">{t('topNav.noNotifications')}</div>
                ) : (
                  <div className="divide-y divide-[#ECE7F3] dark:divide-zinc-850">
                    {notifications.slice(0, 25).map((n) => (
                      <button
                        key={n.id}
                        onClick={() => { onOpenNotification?.(n); setNotifOpen(false); }}
                        className={`w-full flex gap-3 px-4 py-3 text-start hover:bg-[#7C3AED]/5 transition ${!n.read ? 'bg-[#7C3AED]/5' : ''}`}
                      >
                        {n.actorAvatar
                          ? <UserFrame userId={n.actorId}><img src={n.actorAvatar} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" referrerPolicy="no-referrer" /></UserFrame>
                          : <span className="w-9 h-9 rounded-full bg-[#7C3AED]/15 flex items-center justify-center text-[#7C3AED] shrink-0">🪶</span>}
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-bold text-[#14100D] dark:text-white truncate">{notificationText(n).title}</span>
                          <span className="block text-[11px] text-[#6B5A48] dark:text-[#B8A992] line-clamp-2">{notificationText(n).message}</span>
                          {chapterLabelFor?.(n) && (
                            <span className="block text-[11px] font-bold text-[#7C3AED] dark:text-[#C4B5FD] truncate">{chapterLabelFor(n)}</span>
                          )}
                          <span className="block text-[11px] text-[#8A7A6A] mt-0.5">{fmtDate(n.createdAt)}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Avatar -> profil */}
          <button onClick={() => go('profile')} className="ms-1 shrink-0 relative" aria-label={t('topNav.profile')}>
            {currentUser.avatar ? (
              <UserFrame userId={currentUser.id}>
                <img
                src={currentUser.avatar}
                alt={currentUser.username}
                className={`w-9 h-9 rounded-full object-cover ring-2 transition ${activeTab === 'profile' ? 'ring-[#7C3AED]' : 'ring-[#7C3AED]/20 hover:ring-[#7C3AED]/50'}`}
                referrerPolicy="no-referrer"
              />
              </UserFrame>
            ) : (
              <span className={`w-9 h-9 rounded-full flex items-center justify-center bg-[#EBE4FB] dark:bg-[#2A221C] text-sm font-bold text-[#5626A8] dark:text-[#D7C9F7] ring-2 transition ${activeTab === 'profile' ? 'ring-[#7C3AED]' : 'ring-[#7C3AED]/20 hover:ring-[#7C3AED]/50'}`}>
                {currentUser.username.charAt(0).toUpperCase()}
              </span>
            )}
            {currentUser.isVerified && (
              <span className="absolute -bottom-1 -end-1 bg-white dark:bg-[#14100D] rounded-full p-[0.5px] scale-90">
                <VerifiedBadge size="xs" />
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

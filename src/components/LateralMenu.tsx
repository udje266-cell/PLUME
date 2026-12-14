/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Volet de navigation lateral (inspire du navigation drawer Material 3) :
 * profil compact, raccourcis principaux, « Decouvrir » replie, reglages en bas.
 * Les donnees d'etat viennent de menuBridge (publiees par MainNavigation).
 */

import UserFrame from './UserFrame';
import React, { useEffect, useRef, useState } from 'react';
import {
  Home, Compass, LibraryBig, PenTool, MessageSquare, Bell, Trophy, ShieldCheck,
  Settings, Lock, HelpCircle, Moon, Sun, LogOut, X, ChevronRight, Bug, CalendarHeart, Feather, Target } from 'lucide-react';
import { showToast } from '../utils/native';
import { Trans, useTranslation } from 'react-i18next';
import { getCurrentLanguage, isRtl } from '../i18n';
import DiscoverSection from './lateralMenu/DiscoverSection';
import { MENU_EVENTS, emitMenuEvent, useMenuContext, type MenuTab } from './lateralMenu/menuBridge';
import { APP_VERSION as DEFAULT_APP_VERSION } from '../appVersion';
import { canUserWrite } from './MainNavigation';
import ApkDownloadLink from './ApkDownloadLink';
import { BUG_REPORT_EVENT } from './support/BugReportSheet';
import { RECAP_EVENT } from './recap/MonthlyRecap';
import { useSecretTaps, useShopFound, SHOP_OPEN_EVENT } from '../utils/shopSecret';
import { challengeBadgeLabel, refreshChallengeBadge, useChallengeBadge } from '../utils/challengeBadge';

interface LateralMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onFilterSelect: (type: 'genre' | 'category' | 'ambiance' | 'format' | 'language' | 'ranking', value: string) => void;
  activeFilter: { type: string; value: string } | null;
  onLogout: () => void;
}

const APP_VERSION: string = (import.meta.env.VITE_APP_VERSION as string | undefined) ?? DEFAULT_APP_VERSION;
const SWIPE_CLOSE_PX = 60;
const FOCUSABLE = 'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

const rowBase = 'w-full min-h-[48px] flex items-center gap-3 px-3 rounded-full text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B9A2F1]';
const rowIdle = 'text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814]';
const rowActive = 'bg-[#EBE4FB] text-[#5626A8] font-semibold dark:bg-[#2A2140] dark:text-[#D7C9F7]';
const sectionTitle = 'px-6 pt-4 pb-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#9A8F86] dark:text-[#8C7F72]';

function Badge({ count, label }: { count: number; label?: string }) {
  if (count <= 0) return null;
  return (
    <span className="ms-auto min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#7C3AED] text-white dark:bg-[#B9A2F1] dark:text-[#14100D] text-[12px] font-bold flex items-center justify-center">
      {label ?? (count > 99 ? '99+' : count)}
    </span>
  );
}

export default function LateralMenu({ isOpen, onClose, onFilterSelect, activeFilter, onLogout }: LateralMenuProps) {
  const { t } = useTranslation('nav');
  const secretTap = useSecretTaps();
  // La boutique n'apparait dans le menu qu'une fois son secret decouvert.
  const shopFound = useShopFound();
  const rtl = isRtl(getCurrentLanguage());
  const ctx = useMenuContext();
  const readyChallenges = useChallengeBadge();
  // A chaque ouverture du volet, on remet a jour le nombre de defis reussis.
  useEffect(() => { if (isOpen) refreshChallengeBadge(); }, [isOpen]);
  const panelRef = useRef<HTMLElement>(null);
  const touchStartX = useRef<number | null>(null);
  const [dragX, setDragX] = useState(0);
  const [confirmLogout, setConfirmLogout] = useState(false);

  // onClose change a chaque rendu du parent : on le lit via une ref pour que
  // l'effet ne se relance PAS (il remettait le focus en haut et faisait
  // remonter le volet pendant qu'on le faisait defiler).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Echap, piege de focus, focus initial et restitution.
  useEffect(() => {
    if (!isOpen) { setConfirmLogout(false); return; }
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onCloseRef.current(); return; }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus?.({ preventScroll: true }); };
  }, [isOpen]);

  const go = (tab: MenuTab) => { emitMenuEvent(MENU_EVENTS.navigate, { tab }); onClose(); };
  const act = (fn: () => void) => () => { fn(); onClose(); };

  const user = ctx.user;
  const isAdmin = user?.role === 'Administrateur';
  const canWrite = canUserWrite(user);

  const mainItems: { tab: MenuTab; label: string; Icon: typeof Home; badge?: number; badgeLabel?: string }[] = [
    { tab: 'home', label: t('menu.home'), Icon: Home },
    { tab: 'explore', label: t('menu.explore'), Icon: Compass },
    { tab: 'library', label: t('menu.library'), Icon: LibraryBig },
    ...(canWrite ? [{ tab: 'write' as MenuTab, label: t('menu.workshop'), Icon: PenTool }] : []),
    { tab: 'messages', label: t('menu.messages'), Icon: MessageSquare, badge: ctx.unreadMessages },
    { tab: 'achievements', label: t('menu.achievements'), Icon: Trophy },
    { tab: 'challenges', label: t('menu.challenges'), Icon: Target, badge: readyChallenges, badgeLabel: challengeBadgeLabel(readyChallenges) },
  ];

  const touchStartY = useRef<number | null>(null);
  const swipeAxis = useRef<'x' | 'y' | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    swipeAxis.current = null;
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const dx = e.touches[0].clientX - touchStartX.current;
    const dy = e.touches[0].clientY - touchStartY.current;
    // On ne decide l'axe qu'une fois : un geste vertical reste un defilement.
    if (!swipeAxis.current && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      swipeAxis.current = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    // En RTL le volet est a droite : on le referme en glissant vers la droite.
    if (swipeAxis.current === 'x') setDragX(rtl ? Math.max(0, dx) : Math.min(0, dx));
  };
  const onTouchEnd = () => {
    if (Math.abs(dragX) > SWIPE_CLOSE_PX) onClose();
    touchStartX.current = null;
    touchStartY.current = null;
    swipeAxis.current = null;
    setDragX(0);
  };

  return (
    <>
      <div
        aria-hidden
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-[#241A14]/40 dark:bg-black/55 transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('menu.label')}
        aria-hidden={!isOpen}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        style={dragX ? { transform: `translateX(${dragX}px)`, transition: 'none' } : undefined}
        className={`fixed inset-y-0 start-0 z-50 h-[100dvh] w-[84%] max-w-[340px] flex flex-col bg-[#FAF8FD] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] rounded-e-[24px] shadow-[8px_0_32px_rgba(36,26,20,0.10)] rtl:shadow-[-8px_0_32px_rgba(36,26,20,0.10)] dark:shadow-[8px_0_32px_rgba(0,0,0,0.4)] transition-transform duration-300 ease-out pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] ${isOpen ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full invisible'}`}
      >
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch]">
          {/* En-tete : profil compact */}
          <div className="px-4 pt-4 pb-2">
            <div className="flex items-start gap-3 p-3 rounded-[20px] bg-[#F3EFF9] dark:bg-[#1E1814]">
              {user?.avatar ? (
                <UserFrame userId={user?.id}><img src={user.avatar} alt="" className="w-12 h-12 rounded-full object-cover shrink-0" /></UserFrame>
              ) : (
                <div className="w-12 h-12 rounded-full bg-[#D7C9F7] dark:bg-[#3A2F27] shrink-0" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-serif text-[17px] font-semibold leading-tight truncate">{user?.username ?? t('menu.guest')}</p>
                {user && <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] truncate">@{user.username.replace(/^@+/, '')}</p>}
                {user && (
                  <p className="mt-1 text-[12px] text-[#6B5A48] dark:text-[#B8A992]">
                    <Trans t={t} i18nKey="menu.stats" values={{ followers: user.followersCount, following: user.followingCount }} components={{ b: <strong className="text-[#241A14] dark:text-[#F1E8DA]" /> }} />
                  </p>
                )}
              </div>
              <button type="button" onClick={onClose} aria-label={t('menu.close')} className="-me-1 -mt-1 h-10 w-10 shrink-0 flex items-center justify-center rounded-full text-[#6B5A48] dark:text-[#B8A992] hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <button type="button" onClick={() => go('profile')} className="mt-1 ms-2 min-h-[44px] inline-flex items-center gap-1 px-2 text-[14px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1]">
              {t('menu.viewProfile')} <ChevronRight className="w-4 h-4 rtl:rotate-180" aria-hidden />
            </button>
          </div>

          {/* Navigation principale */}
          <nav aria-label={t('menu.mainNav')} className="px-3">
            {mainItems.map(({ tab, label, Icon, badge, badgeLabel }) => {
              const active = ctx.activeTab === tab;
              return (
                <button key={tab} type="button" aria-current={active ? 'page' : undefined} onClick={() => go(tab)} className={`${rowBase} ${active ? rowActive : rowIdle}`}>
                  <Icon className="w-5 h-5 shrink-0" aria-hidden />
                  <span>{label}</span>
                  {badge !== undefined && <Badge count={badge} label={badgeLabel} />}
                </button>
              );
            })}
            <button type="button" onClick={act(() => emitMenuEvent(MENU_EVENTS.openNotifications))} className={`${rowBase} ${rowIdle}`}>
              <Bell className="w-5 h-5 shrink-0" aria-hidden />
              <span>{t('menu.notifications')}</span>
              <Badge count={ctx.unreadNotifications} />
            </button>
            {isAdmin && (
              <button type="button" aria-current={ctx.activeTab === 'admin' ? 'page' : undefined} onClick={() => go('admin')} className={`${rowBase} ${ctx.activeTab === 'admin' ? rowActive : rowIdle}`}>
                <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden />
                <span>{t('menu.admin')}</span>
              </button>
            )}
          </nav>

          <div className="mx-6 my-2 h-px bg-[#ECE7F3] dark:bg-[#3A2F27]" />
          <p className={sectionTitle}>{t('menu.discover')}</p>
          <DiscoverSection activeFilter={activeFilter} onSelect={(type, value) => { onFilterSelect(type, value); onClose(); }} />

          <div className="mx-6 my-2 h-px bg-[#ECE7F3] dark:bg-[#3A2F27]" />
          <div className="px-3 pb-2">
            <button type="button" onClick={act(() => emitMenuEvent(MENU_EVENTS.openSettings))} className={`${rowBase} ${rowIdle}`}>
              <Settings className="w-5 h-5 shrink-0" aria-hidden /><span>{t('menu.settings')}</span>
            </button>
            <button type="button" onClick={act(() => emitMenuEvent(MENU_EVENTS.openSettings, { section: 'privacy' }))} className={`${rowBase} ${rowIdle}`}>
              <Lock className="w-5 h-5 shrink-0" aria-hidden /><span>{t('menu.privacy')}</span>
            </button>
            <ApkDownloadLink variant="row" className={`${rowBase} ${rowIdle}`} />
            {shopFound && (
              <button type="button" id="sidebar-shop-btn" onClick={act(() => window.dispatchEvent(new Event(SHOP_OPEN_EVENT)))} className={`${rowBase} ${rowIdle}`}>
                <Feather className="w-5 h-5 shrink-0 text-[#B07A12]" aria-hidden /><span>{t('menu.shop')}</span>
              </button>
            )}
            <button type="button" id="sidebar-recap-btn" onClick={act(() => window.dispatchEvent(new Event(RECAP_EVENT)))} className={`${rowBase} ${rowIdle}`}>
              <CalendarHeart className="w-5 h-5 shrink-0" aria-hidden /><span>{t('menu.recap')}</span>
            </button>
            <button type="button" id="sidebar-bug-btn" onClick={act(() => window.dispatchEvent(new Event(BUG_REPORT_EVENT)))} className={`${rowBase} ${rowIdle}`}>
              <Bug className="w-5 h-5 shrink-0" aria-hidden /><span>{t('menu.reportBug')}</span>
            </button>
            <button
              id="sidebar-help-btn"
              type="button"
              onClick={act(() => showToast(t('menu.helpToast')))}
              className={`${rowBase} ${rowIdle}`}
            >
              <HelpCircle className="w-5 h-5 shrink-0" aria-hidden /><span>{t('menu.help')}</span>
            </button>
            <button type="button" role="switch" aria-checked={ctx.darkMode} onClick={() => emitMenuEvent(MENU_EVENTS.toggleTheme)} className={`${rowBase} ${rowIdle}`}>
              {ctx.darkMode ? <Sun className="w-5 h-5 shrink-0" aria-hidden /> : <Moon className="w-5 h-5 shrink-0" aria-hidden />}
              <span>{t('menu.darkTheme')}</span>
              <span className={`ms-auto w-10 h-6 rounded-full p-0.5 transition-colors ${ctx.darkMode ? 'bg-[#B9A2F1]' : 'bg-[#D7C9F7]'}`} aria-hidden>
                <span className={`block w-5 h-5 rounded-full bg-white dark:bg-[#14100D] transition-transform ${ctx.darkMode ? 'translate-x-4 rtl:-translate-x-4' : ''}`} />
              </span>
            </button>
            {confirmLogout ? (
              <div className="mt-1 p-3 rounded-[16px] bg-[#FFF1EC] dark:bg-[#2A1812]" role="alertdialog" aria-label={t('menu.logoutConfirmLabel')}>
                <p className="text-[14px] mb-2">{t('menu.logoutQuestion')}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setConfirmLogout(false)} className="flex-1 min-h-[44px] rounded-full text-[14px] font-semibold bg-white dark:bg-[#1E1814]">{t('common:cancel')}</button>
                  <button id="sidebar-logout-btn" type="button" onClick={act(onLogout)} className="flex-1 min-h-[44px] rounded-full text-[14px] font-semibold bg-[#B3361A] text-white dark:bg-[#FF8A6E] dark:text-[#14100D]">{t('menu.logoutAction')}</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmLogout(true)} className={`${rowBase} text-[#B3361A] dark:text-[#FF8A6E] hover:bg-[#FFF1EC] dark:hover:bg-[#2A1812]`}>
                <LogOut className="w-5 h-5 shrink-0" aria-hidden /><span>{t('menu.logout')}</span>
              </button>
            )}
          </div>
          {/* Le numero de version garde un secret… */}
          <p className="inline-block px-6 pb-4 text-[12px] text-[#9A8F86] dark:text-[#8C7F72] select-none cursor-default" onClick={secretTap}>PLUME · {t('common:version', { version: APP_VERSION })}</p>
        </div>
      </aside>
    </>
  );
}

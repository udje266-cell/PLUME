/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { confirmDelete, confirmDialog } from './ui/ConfirmHost';
import React, { useState } from 'react';
import { useTranslation, Trans } from 'react-i18next';
import { 
  ShieldCheck, 
  Trash2, 
  ShieldAlert, 
  CheckCircle, 
  Users, 
  BookOpen, 
  UserPlus, 
  X, 
  Check, 
  Award,
  SlidersHorizontal,
  FolderLock,
  RotateCcw,
  Sparkles
} from 'lucide-react';
import { User, Story } from '../types';
import { displayRole } from '../utils/role';
import { VerifiedBadge } from './VerifiedBadge';
import { showToast } from '../utils/native';
import { formatNumber } from '../i18n/format';
import { labelGenre } from '../i18n/taxonomy';
import ShopDiscoverers from './admin/ShopDiscoverers';
import DawnPackAdmin from './admin/DawnPackAdmin';
import ModerationCenter from './admin/ModerationCenter';
import UsageQuotas from './admin/UsageQuotas';

interface AdminDashboardProps {
  currentUser: User;
  allUsers: User[];
  stories: Story[];
  onToggleUserVerification: (userId: string) => void;
  onToggleUserFeatured?: (userId: string) => void;
  onBanUser: (userId: string) => void;
  onUnbanUser: (userId: string) => void;
  onDeleteStory: (storyId: string) => void;
  onDismissFlag: (storyId: string) => void;
  onDismissUserFlag: (userId: string) => void;
}

export default function AdminDashboard({
  currentUser,
  allUsers,
  stories,
  onToggleUserVerification,
  onToggleUserFeatured,
  onBanUser,
  onUnbanUser,
  onDeleteStory,
  onDismissFlag,
  onDismissUserFlag
}: AdminDashboardProps) {

  const { t } = useTranslation('admin');
  const [activeSegment, setActiveSegment] = useState<'moderation' | 'users-management'>('moderation');

  // Cible de défilement : quand on clique une carte de stat, on bascule vers le
  // bon segment et on fait défiler jusqu'à la liste correspondante.
  const segmentRef = React.useRef<HTMLDivElement>(null);
  const goToSegment = (segment: 'moderation' | 'users-management') => {
    setActiveSegment(segment);
    setTimeout(() => segmentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  // Compute stats metrics
  const totalVerifiedAuthors = allUsers.filter(u => u.isVerified).length;
  const flaggedStories = stories.filter(s => s.isFlagged);
  const flaggedUsers = allUsers.filter(u => u.isFlagged);
  const aggregateVols = stories.reduce((sum, s) => sum + s.views, 0);

  return (
    <div className="lg:max-w-none mx-auto px-4 sm:px-6 lg:px-10 xl:px-16 py-8 space-y-8 animate-fade-in text-start text-[#241A14] dark:text-[#F1E8DA]">
      
      {/* Intro banner */}
      <div>
        <h1 className="font-serif text-[28px] md:text-[38px] font-bold leading-[1.02] tracking-[-0.035em] flex items-center gap-3">
          <ShieldCheck className="w-8 h-8 shrink-0 -rotate-6 text-[#7C3AED] dark:text-[#B9A2F1]" />
          <span>{t('title')}</span>
        </h1>
        <p className="plume-hand -rotate-1 origin-left rtl:origin-right text-[20px] leading-tight text-[#6B5A48] dark:text-[#B8A992] mt-2 max-w-2xl">
          {t('subtitle')}
        </p>
      </div>

      {/* Global Analytics Board */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        
        <button
          id="stat-card-members"
          type="button"
          onClick={() => goToSegment('users-management')}
          className="text-start bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5 transition hover:-translate-y-0.5 hover:shadow-[0_2px_12px_rgba(124,58,237,0.08)] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
        >
          <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] block">{t('stats.members')}</span>
          <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] mt-2">{formatNumber(allUsers.length)}</p>
          <div className="text-[12px] text-[#7C3AED] dark:text-[#B9A2F1] mt-1.5 font-bold">{t('stats.manageAccounts')}</div>
        </button>

        <div className="bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5">
          <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] block">{t('stats.publications')}</span>
          <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] mt-2">{formatNumber(stories.length)}</p>
          <div className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] mt-1">{t('stats.publishedCount', { count: formatNumber(stories.filter(s => s.status === 'Publié').length) })}</div>
        </div>

        <button
          id="stat-card-reports"
          type="button"
          onClick={() => goToSegment('moderation')}
          className="relative text-start bg-[#EBE4FB] border-[1.5px] border-[#ECE7F3] rounded-[20px] p-5 shadow-[0_2px_12px_rgba(124,58,237,0.08)] transition hover:-translate-y-0.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
        >
          <span className="text-[13px] font-bold text-[#241A14] block">{t('stats.reports')}</span>
          <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] text-[#7C3AED] mt-2">{formatNumber(flaggedStories.length + flaggedUsers.length)}</p>
          <div className="text-[12px] text-[#241A14] mt-1.5 font-bold">{t('stats.handleReports')}</div>
        </button>

        <div className="bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5">
          <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] block">{t('stats.reads')}</span>
          <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] mt-2">{formatNumber(aggregateVols)}</p>
          <div className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] mt-1">{t('stats.readsHint')}</div>
        </div>

      </div>

      {/* Comptes qui ont decouvert la boutique secrete. */}
      <ModerationCenter />

      <UsageQuotas />

      <ShopDiscoverers />

      <DawnPackAdmin me={{ id: currentUser.id, username: currentUser.username, avatar: currentUser.avatar || null }} />

      {/* Navigation Tabs between Moderation and Users */}
      <div ref={segmentRef} className="flex flex-wrap gap-2 scroll-mt-4">
        <button
          id="admin-tab-moderation"
          onClick={() => setActiveSegment('moderation')}
          className={`flex min-h-[44px] items-center gap-1.5 px-5 py-2 rounded-full border-[1.5px] text-[14px] font-bold transition-all ${
            activeSegment === 'moderation'
              ? 'bg-[#7C3AED] text-[#FAF8FD] border-[#ECE7F3]'
              : 'bg-[#F3EFF9] text-[#241A14] border-transparent hover:border-[#ECE7F3] dark:bg-[#1E1814] dark:text-[#F1E8DA] dark:border-[#3A2F27]'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>{t('tabs.reports', { count: formatNumber(flaggedStories.length + flaggedUsers.length) })}</span>
        </button>

        <button
          id="admin-tab-users"
          onClick={() => setActiveSegment('users-management')}
          className={`flex min-h-[44px] items-center gap-1.5 px-5 py-2 rounded-full border-[1.5px] text-[14px] font-bold transition-all ${
            activeSegment === 'users-management'
              ? 'bg-[#7C3AED] text-[#FAF8FD] border-[#ECE7F3]'
              : 'bg-[#F3EFF9] text-[#241A14] border-transparent hover:border-[#ECE7F3] dark:bg-[#1E1814] dark:text-[#F1E8DA] dark:border-[#3A2F27]'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>{t('tabs.certifications')}</span>
        </button>
      </div>

      {/* Routing content views */}
      {activeSegment === 'moderation' ? (
        /* MODERATION CASE TABS */
        <div className="space-y-8 animate-fade-in">
          
          {/* SECTION : HISTOIRES SIGNALÉES */}
          <div className="space-y-4">
            <h3 className="font-serif text-[22px] font-bold tracking-[-0.02em] border-b border-[#ECE7F3] dark:border-[#3A2F27] pb-2 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4" />
              <span>{t('stories.title', { count: formatNumber(flaggedStories.length) })}</span>
            </h3>

            {flaggedStories.length === 0 ? (
              <div className="bg-white dark:bg-[#1E1814] border-[1.5px] border-dashed border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] py-8 text-center min-h-[140px] flex flex-col justify-center items-center">
                <CheckCircle className="w-8 h-8 -rotate-6 text-[#7C3AED] dark:text-[#B9A2F1] mb-2" />
                <h4 className="font-serif text-[18px] font-bold leading-tight">{t('stories.emptyTitle')}</h4>
                <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] mt-1">{t('stories.emptyDesc')}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {flaggedStories.map((story) => (
                  <div 
                    key={story.id} 
                    id={`flagged-story-admin-card-${story.id}`}
                    className="bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none"
                  >
                    
                    {/* Left part: details on why the story is flagged */}
                    <div className="space-y-2 flex-1 text-start">
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] font-extrabold text-white bg-[#9B78EA] border-[1.5px] border-[#ECE7F3] px-2 py-0.5 rounded-xl">
                          {t('stories.badge')}
                        </span>
                        <span className="text-[12px] font-mono text-[#6B5A48] dark:text-[#B8A992]" dir="ltr">ID: {story.id}</span>
                      </div>

                      <h4 className="font-serif text-[18px] font-bold tracking-[-0.02em]">{story.title}</h4>
                      <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] leading-normal line-clamp-2">
                        {t('stories.synopsis', { text: story.description })}
                      </p>

                      <div className="p-3 bg-[#FFF3C4] dark:bg-[#2E2610] border-[1.5px] border-dashed border-[#ECE7F3]/40 dark:border-[#EBE4FB]/40 rounded-[14px]">
                        <p className="text-[14px] text-[#241A14] dark:text-[#FFE89A] leading-relaxed">
                          <strong className="font-bold me-1 block sm:inline">{t('reasonLabel')}</strong>
                          {story.flagReason || t('noReason')}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#6B5A48] dark:text-[#B8A992]">
                        <span><Trans t={t} i18nKey="stories.author" values={{ name: story.authorName }} components={{ b: <strong /> }} /></span>
                        <span>•</span>
                        <span><Trans t={t} i18nKey="stories.genre" values={{ genre: labelGenre(story.genre) }} components={{ b: <strong /> }} /></span>
                      </div>
                    </div>

                    {/* Actions buttons panel */}
                    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end flex-shrink-0">
                      <button
                        id={`dismiss-flag-btn-${story.id}`}
                        onClick={() => {
                          onDismissFlag(story.id);
                          showToast(t('stories.dismissedToast', { title: story.title }));
                        }}
                        className="min-h-[44px] px-4 rounded-full border-[1.5px] border-[#ECE7F3] bg-white text-[#241A14] hover:bg-[#EBE4FB] text-[13px] font-bold transition flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t('stories.restore')}</span>
                      </button>

                      <button
                        id={`delete-story-admin-btn-${story.id}`}
                        onClick={async () => {
                          if (await confirmDelete(t('stories.deleteConfirm', { title: story.title }))) {
                            onDeleteStory(story.id);
                          }
                        }}
                        className="min-h-[44px] px-4 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#FDECEC] text-[#B3361A] hover:bg-[#FAD9D9] dark:bg-[#3A1E1A] dark:text-[#F4A8A0] text-[13px] font-bold transition flex items-center gap-1.5 cursor-pointer dark:border-[#9B78EA]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('stories.delete')}</span>
                      </button>
                    </div>

                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SECTION : COMPTES D'UTILISATEURS SIGNALÉS */}
          <div className="space-y-4 pt-4">
            <h3 className="font-serif text-[22px] font-bold tracking-[-0.02em] border-b border-[#ECE7F3] dark:border-[#3A2F27] pb-2 flex items-center gap-2">
              <Users className="w-4 h-4" />
              <span>{t('users.title', { count: formatNumber(flaggedUsers.length) })}</span>
            </h3>

            {flaggedUsers.length === 0 ? (
              <div className="bg-white dark:bg-[#1E1814] border-[1.5px] border-dashed border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] py-8 text-center min-h-[140px] flex flex-col justify-center items-center">
                <CheckCircle className="w-8 h-8 -rotate-6 text-[#7C3AED] dark:text-[#B9A2F1] mb-2" />
                <h4 className="font-serif text-[18px] font-bold leading-tight">{t('users.emptyTitle')}</h4>
                <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] mt-1">{t('users.emptyDesc')}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {flaggedUsers.map((user) => (
                  <div 
                    key={user.id} 
                    id={`flagged-user-admin-card-${user.id}`}
                    className="bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none"
                  >
                    
                    {/* Left part: details on why the user is flagged */}
                    <div className="space-y-2 flex-1 text-start">
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] font-extrabold text-white bg-[#9B78EA] border-[1.5px] border-[#ECE7F3] px-2 py-0.5 rounded-xl">
                          {t('users.badge')}
                        </span>
                        <span className="text-[12px] font-mono text-[#6B5A48] dark:text-[#B8A992]" dir="ltr">ID: {user.id}</span>
                      </div>

                      <div className="flex items-center gap-3">
                        <img
                          src={user.avatar}
                          alt={user.username}
                          className="w-11 h-11 rounded-full object-cover border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27]"
                          referrerPolicy="no-referrer"
                        />
                        <div>
                          <h4 className="font-serif text-[17px] font-bold tracking-[-0.02em] flex items-center gap-1.5 leading-none">
                            <span>{user.username}</span>
                            {user.isVerified && <VerifiedBadge size="sm" />}
                          </h4>
                          <span className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{t('roleLine', { email: user.email, role: displayRole(user.role) })}</span>
                        </div>
                      </div>

                      <div className="p-3 bg-[#FFF3C4] dark:bg-[#2E2610] border-[1.5px] border-dashed border-[#ECE7F3]/40 dark:border-[#EBE4FB]/40 rounded-[14px]">
                        <p className="text-[14px] text-[#241A14] dark:text-[#FFE89A] leading-relaxed">
                          <strong className="font-bold me-1 block sm:inline">{t('reasonLabel')}</strong>
                          {user.flagReason || t('noReason')}
                        </p>
                      </div>
                    </div>

                    {/* Actions buttons panel */}
                    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end flex-shrink-0">
                      <button
                        id={`dismiss-user-flag-btn-${user.id}`}
                        onClick={() => {
                          onDismissUserFlag(user.id);
                          showToast(t('users.dismissedToast', { username: user.username }));
                        }}
                        className="min-h-[44px] px-4 rounded-full border-[1.5px] border-[#ECE7F3] bg-white text-[#241A14] hover:bg-[#EBE4FB] text-[13px] font-bold transition flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t('users.restore')}</span>
                      </button>

                      {user.id !== currentUser.id && user.role !== 'Administrateur' && !user.isBanned && <button
                        id={`ban-user-admin-btn-${user.id}`}
                        onClick={async () => {
                          if (await confirmDialog(t('users.banConfirm', { username: user.username }), { danger: true })) {
                            onBanUser(user.id);
                            showToast(t('users.bannedToast', { username: user.username }));
                          }
                        }}
                        className="min-h-[44px] px-4 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#FDECEC] text-[#B3361A] hover:bg-[#FAD9D9] dark:bg-[#3A1E1A] dark:text-[#F4A8A0] text-[13px] font-bold transition flex items-center gap-1.5 cursor-pointer dark:border-[#9B78EA]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('users.ban')}</span>
                      </button>}
                    </div>

                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      ) : (
        /* AUTHORS LIST / VERIFY CERTIFICATIONS */
        <div className="space-y-4">
          <h3 className="font-serif text-[22px] font-bold tracking-[-0.02em] block">
            {t('certif.title')}
          </h3>

          <div className="bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] overflow-hidden divide-y divide-[#E3D8C6] dark:divide-[#3A2F27]">
            {allUsers.map((user) => {
              return (
                <div 
                  key={user.id} 
                  id={`admin-user-row-${user.id}`}
                  className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-start"
                >
                  
                  {/* Left details */}
                  <div className="flex items-center gap-3">
                    <img
                      src={user.avatar}
                      alt={user.username}
                      className="w-11 h-11 rounded-full object-cover border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27]"
                      referrerPolicy="no-referrer"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[15px] font-bold leading-tight">
                          {user.username}
                        </span>
                        {user.isVerified && <VerifiedBadge size="sm" />}
                        {user.isBanned && (
                          <span className="text-[11px] font-extrabold text-white bg-[#9B78EA] border border-[#ECE7F3] px-1.5 py-0.5 rounded">
                            {t('certif.suspended')}
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{t('roleLine', { email: user.email, role: displayRole(user.role) })}</p>
                    </div>
                  </div>

                  {/* Operational controls */}
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">

                    {/* Mise en avant du compte */}
                    {onToggleUserFeatured && user.id !== currentUser.id && (
                      <button
                        onClick={() => onToggleUserFeatured(user.id)}
                        className={`min-h-[40px] px-3.5 rounded-full text-[13px] font-bold transition flex items-center gap-1.5 border-[1.5px] ${
                          user.featured
                            ? 'bg-[#EBE4FB] text-[#241A14] border-[#ECE7F3]'
                            : 'bg-white text-[#241A14] border-[#ECE7F3] hover:border-[#ECE7F3] dark:bg-[#14100D] dark:text-[#F1E8DA] dark:border-[#3A2F27]'
                        }`}
                        title={t('certif.featureTitle')}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{user.featured ? t('certif.featuredOn') : t('certif.feature')}</span>
                      </button>
                    )}

                    {(user.role === 'Auteur' || user.isVerified) ? (
                      <button
                        id={`toggle-verification-${user.id}`}
                        onClick={() => onToggleUserVerification(user.id)}
                        className={`min-h-[40px] px-3.5 rounded-full text-[13px] font-bold transition flex items-center gap-1.5 border-[1.5px] cursor-pointer ${
                          user.isVerified
                            ? 'bg-[#7C3AED] text-[#FAF8FD] border-[#ECE7F3] hover:bg-[#6A2FCF]'
                            : 'bg-[#EBE4FB] text-[#5626A8] border-[#7C3AED] hover:bg-[#C9D0F5] dark:bg-[#5626A8]/40 dark:text-[#EBE4FB] dark:border-[#B9A2F1]/50'
                        }`}
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>{user.isVerified ? t('certif.revoke') : t('certif.certify')}</span>
                      </button>
                    ) : (
                      <span className="plume-hand min-w-0 text-[17px] text-[#6B5A48] dark:text-[#B8A992] px-2">{t('certif.authorsOnly')}</span>
                    )}

                    {/* Suspension / réactivation (jamais soi-même ni un autre admin) */}
                    {user.id !== currentUser.id && user.role !== 'Administrateur' && (
                      user.isBanned ? (
                        <button
                          id={`unban-user-btn-${user.id}`}
                          onClick={() => onUnbanUser(user.id)}
                          className="shrink-0 whitespace-nowrap min-h-[40px] px-3.5 text-[13px] font-bold text-[#241A14] bg-[#EBE4FB] border-[1.5px] border-[#ECE7F3] hover:brightness-105 rounded-full transition cursor-pointer flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{t('certif.reactivate')}</span>
                        </button>
                      ) : (
                        <button
                          id={`ban-user-btn-${user.id}`}
                          onClick={async () => {
                            if (await confirmDialog(t('certif.banConfirm', { username: user.username }), { danger: true })) {
                              onBanUser(user.id);
                            }
                          }}
                          className="shrink-0 whitespace-nowrap min-h-[40px] px-3.5 text-[13px] font-bold text-[#B3361A] dark:text-[#FF8A6E] bg-white dark:bg-[#14100D] border-[1.5px] border-[#B3361A] dark:border-[#FF8A6E] hover:bg-[#FFE1D8] rounded-full transition cursor-pointer"
                        >
                          {t('certif.ban')}
                        </button>
                      )
                    )}

                  </div>

                </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
}

/* eslint-disable @typescript-eslint/no-unused-vars */
/**
 * Paramètres > section « PrivacySection ».
 * JSX repris tel quel de l'ancienne modale de ProfileView : l'état et les
 * handlers restent dans ProfileView et arrivent via `ctx` (aucune logique perdue).
 */
import React from 'react';
import { 
  User as UserIcon, 
  Settings, 
  Mail, 
  Calendar, 
  Sparkles, 
  PenTool, 
  BookOpen, 
  CheckCircle, 
  Plus, 
  Users, 
  Trash2,
  BookmarkCheck,
  ShieldAlert,
  Grid,
  Heart,
  Power,
  Save,
  Check,
  Star,
  Eye,
  ChevronLeft,
  BookMarked,
  Sliders,
  Edit,
  Trash,
  Trophy,
  Award,
  Zap,
  Image as ImageIcon,
  MoreVertical,
  ChevronRight,
  FileText,
  Lock,
  KeyRound,
  X,
  LogOut,
  BarChart3,
  Tag
} from 'lucide-react';
import { VerifiedBadge } from '../VerifiedBadge';
import { levelProgress } from '../../utils/leveling';
import { User, UserRole, Story, Chapter } from '../../types';
import LegendaryTrophies from '../LegendaryTrophies';
import { computePlumePopularity } from '../../utils/plumePopularity';
import { displayRole } from '../../utils/role';
import { GENRES } from '../../data';
import { uploadImageToCloudinary } from '../../utils/uploadImage';
import { authHeaders, setAuthToken } from '../../utils/auth';
import { getNotifSettings, saveNotifSettings, notificationPermission, requestNotificationPermission, playNotificationSound, getNotifCategories, saveNotifCategories, type NotifSettings, type NotifType, type NotifCategories, type NotifCategory } from '../../utils/notify';
import { ensureWebPush } from '../../utils/pwa';
import {

  getUserStats,
  generateReaderAchievements,
  generateAuthorAchievements,
  countAndEvaluateCertification,
  realAuthorStats,
  statsWithRealAuthorData,
  getAchievementEnigma,
  UserStats,
  Achievement
} from '../../utils/achievements';
import { useTranslation } from 'react-i18next';
import type { LegacySettingsCtx } from './types';

export default function PrivacySection({ ctx }: { ctx: LegacySettingsCtx }) {
  const {
    currentUser,
    onUpdateProfile,
    renderBlockedList,
    setShowStatusToast,
    showcaseEnabled,
    toggleShowcaseEnabled,
  } = ctx;
  const { t } = useTranslation('settings');
  return (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[11px] text-[#8A7A6A] font-serif leading-relaxed">
                      {t('privacy.intro')}
                    </p>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl shadow-sm space-y-4">
                      
                      {/* Profil Privé */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pe-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('privacy.privateProfile.label')}</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('privacy.privateProfile.desc')}</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.privateProfile ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ privateProfile: e.target.checked });
                            setShowStatusToast(e.target.checked ? t('privacy.privateProfile.on') : t('privacy.privateProfile.off'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mes abonnés */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pe-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('privacy.showFollowers.label')}</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('privacy.showFollowers.desc')}</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showFollowers ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showFollowers: e.target.checked });
                            setShowStatusToast(e.target.checked ? t('privacy.showFollowers.on') : t('privacy.showFollowers.off'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mes suivis */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pe-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('privacy.showFollowing.label')}</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('privacy.showFollowing.desc')}</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showFollowing ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showFollowing: e.target.checked });
                            setShowStatusToast(e.target.checked ? t('privacy.showFollowing.on') : t('privacy.showFollowing.off'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mes amis */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pe-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('privacy.showFriends.label')}</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('privacy.showFriends.desc')}</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showFriends ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showFriends: e.target.checked });
                            setShowStatusToast(e.target.checked ? t('privacy.showFriends.on') : t('privacy.showFriends.off'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mes mentions */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pe-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('privacy.showMentions.label')}</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('privacy.showMentions.desc')}</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showMentions ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showMentions: e.target.checked });
                            setShowStatusToast(e.target.checked ? t('privacy.showMentions.on') : t('privacy.showMentions.off'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher le nombre de livres lus */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pe-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('privacy.showBooksRead.label')}</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('privacy.showBooksRead.desc')}</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showBooksRead ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showBooksRead: e.target.checked });
                            setShowStatusToast(e.target.checked ? t('privacy.showBooksRead.on') : t('privacy.showBooksRead.off'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher le nombre de livres écrits */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pe-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('privacy.showBooksWritten.label')}</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('privacy.showBooksWritten.desc')}</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showBooksWritten ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showBooksWritten: e.target.checked });
                            setShowStatusToast(e.target.checked ? t('privacy.showBooksWritten.on') : t('privacy.showBooksWritten.off'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher le palmarès / les niveaux */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pe-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('privacy.showPalmares.label')}</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('privacy.showPalmares.desc')}</span>
                        </div>
                        <input
                          type="checkbox" role="switch"
                          checked={currentUser.showPalmares ?? true}
                          onChange={(e) => {
                            onUpdateProfile({ showPalmares: e.target.checked });
                            setShowStatusToast(e.target.checked ? t('privacy.showPalmares.on') : t('privacy.showPalmares.off'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mon sexe */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pe-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('privacy.showGender.label')}</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('privacy.showGender.desc')}</span>
                        </div>
                        <input
                          type="checkbox" role="switch"
                          checked={currentUser.showGender ?? true}
                          onChange={(e) => {
                            onUpdateProfile({ showGender: e.target.checked });
                            setShowStatusToast(e.target.checked ? t('privacy.showGender.on') : t('privacy.showGender.off'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher ma popularité Plume (auteurs uniquement) */}
                      {(currentUser.role === 'Auteur' || currentUser.role === 'Administrateur') && (
                        <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                          <div className="space-y-0.5 pe-4">
                            <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('privacy.showPlumePopularity.label')}</label>
                            <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('privacy.showPlumePopularity.desc')}</span>
                          </div>
                          <input
                            type="checkbox" role="switch"
                            checked={currentUser.showPlumePopularity ?? true}
                            onChange={(e) => {
                              onUpdateProfile({ showPlumePopularity: e.target.checked });
                              setShowStatusToast(e.target.checked ? t('privacy.showPlumePopularity.on') : t('privacy.showPlumePopularity.off'));
                              setTimeout(() => setShowStatusToast(null), 2550);
                            }}
                            className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                          />
                        </div>
                      )}

                      {/* Vitrine des succès (étagère à trophées) */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pe-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('privacy.showcase.label')}</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('privacy.showcase.desc')}</span>
                        </div>
                        <input
                          type="checkbox" role="switch"
                          checked={showcaseEnabled}
                          onChange={(e) => {
                            toggleShowcaseEnabled(e.target.checked);
                            setShowStatusToast(e.target.checked ? t('privacy.showcase.on') : t('privacy.showcase.off'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Messages Privés */}
                      <div className="flex items-center justify-between pb-3 border-b border-[#F5F2FD] dark:border-[#14100D]">
                        <div className="space-y-0.5 pe-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('privacy.allowMessages.label')}</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('privacy.allowMessages.desc')}</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.allowMessages ?? true}
                          onChange={(e) => {
                            onUpdateProfile({ allowMessages: e.target.checked });
                            setShowStatusToast(e.target.checked ? t('privacy.allowMessages.on') : t('privacy.allowMessages.off'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Qui peut me suivre */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#8A7A6A] uppercase tracking-widest block font-mono">{t('privacy.whoCanFollow')}</label>
                        <select 
                          value={currentUser.whoCanFollow ?? 'all'}
                          onChange={(e) => {
                            onUpdateProfile({ whoCanFollow: e.target.value });
                            setShowStatusToast(t('privacy.followSaved'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs px-3 py-2 rounded-xl text-[#14100D] dark:text-[#ECE7F3] focus:outline-none focus:border-[#7C3AED]"
                        >
                          <option value="all">{t('privacy.everyone')}</option>
                          <option value="none">{t('privacy.nobodyFollow')}</option>
                        </select>
                      </div>

                      {/* Qui peut commenter */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#8A7A6A] uppercase tracking-widest block font-mono">{t('privacy.whoCanComment')}</label>
                        <select 
                          value={currentUser.whoCanComment ?? 'all'}
                          onChange={(e) => {
                            onUpdateProfile({ whoCanComment: e.target.value });
                            setShowStatusToast(t('privacy.commentSaved'));
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs px-3 py-2 rounded-xl text-[#14100D] dark:text-[#ECE7F3] focus:outline-none focus:border-[#7C3AED]"
                        >
                          <option value="all">{t('privacy.everyoneLoggedIn')}</option>
                          <option value="followers">{t('privacy.followersOnly')}</option>
                          <option value="none">{t('privacy.nobodyComment')}</option>
                        </select>
                      </div>

                      {/* Comptes Bloqués (liste réelle) */}
                      <div className="pt-2 space-y-1.5">
                        <label className="text-[11px] font-bold text-[#8A7A6A] uppercase tracking-widest block mb-1 font-mono">{t('security.blocked')}</label>
                        {renderBlockedList()}
                      </div>
                    </div>
                  </div>
  );
}

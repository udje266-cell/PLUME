/* eslint-disable @typescript-eslint/no-unused-vars */
/**
 * Paramètres > section « SecuritySection ».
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

export default function SecuritySection({ ctx }: { ctx: LegacySettingsCtx }) {
  const {
    confirmNewPassword,
    currentPassword,
    currentUser,
    handleChangePassword,
    isChangingPassword,
    isSavingPassword,
    newPassword,
    renderBlockedList,
    setConfirmNewPassword,
    setCurrentPassword,
    setIsChangingPassword,
    setNewPassword,
  } = ctx;
  const { t } = useTranslation('settings');
  return (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[11px] text-[#8A7A6A] font-serif leading-relaxed">
                      {t('security.intro')}
                    </p>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-4">
                      
                      {/* Connexions Actives */}
                      <div className="space-y-2">
                        <label className="text-[11px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">{t('security.sessions')}</label>
                        <div className="space-y-1.5 font-mono text-[11px] leading-tight text-[#6B5A48]">
                          <div className="flex items-center justify-between p-2 bg-white dark:bg-[#14100D] rounded-lg border border-[#8656E6]/10">
                            <span>{t('security.thisDevice')}</span>
                            <span className="text-[#6A2FCF] font-bold uppercase text-[11px]">{t('security.active')}</span>
                          </div>
                          <p className="text-[11px] text-[#8A7A6A] italic font-sans px-0.5">{t('security.singleDevice')}</p>
                        </div>
                      </div>

                      {/* Mot De Passe */}
                      <div className="space-y-2.5 pt-2 border-t border-[#F5F2FD] dark:border-[#3A2F27]">
                        <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block font-sans">{t('security.changePassword')}</label>
                        {isChangingPassword ? (
                          <div className="space-y-2">
                            <input
                              type="password"
                              autoComplete="current-password"
                              placeholder={t('security.currentPassword')}
                              value={currentPassword}
                              onChange={(e) => setCurrentPassword(e.target.value)}
                              className="w-full bg-white dark:bg-[#14100D] border border-[#D7C9F7] dark:border-[#3A2F27] text-xs px-3 py-1.5 rounded-xl text-[#1E1814] dark:text-[#ECE7F3]"
                            />
                            <input
                              type="password"
                              autoComplete="new-password"
                              placeholder={t('security.newPassword')}
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              className="w-full bg-white dark:bg-[#14100D] border border-[#D7C9F7] dark:border-[#3A2F27] text-xs px-3 py-1.5 rounded-xl text-[#1E1814] dark:text-[#ECE7F3]"
                            />
                            <input
                              type="password"
                              autoComplete="new-password"
                              placeholder={t('security.confirmPassword')}
                              value={confirmNewPassword}
                              onChange={(e) => setConfirmNewPassword(e.target.value)}
                              className="w-full bg-white dark:bg-[#14100D] border border-[#D7C9F7] dark:border-[#3A2F27] text-xs px-3 py-1.5 rounded-xl text-[#1E1814] dark:text-[#ECE7F3]"
                            />
                            <div className="flex gap-2 pt-1 font-sans">
                              <button
                                disabled={isSavingPassword}
                                onClick={handleChangePassword}
                                className="py-1 px-3 bg-[#7C3AED] hover:bg-[#5626A8] text-white rounded-lg text-[11px] font-black uppercase transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {isSavingPassword ? t('security.saving') : t('common:save')}
                              </button>
                              <button
                                onClick={() => {
                                  setCurrentPassword('');
                                  setNewPassword('');
                                  setConfirmNewPassword('');
                                  setIsChangingPassword(false);
                                }}
                                className="py-1 px-3 bg-[#ECE7F3] dark:bg-[#14100D] text-[#3A2F27] dark:text-[#D7C9F7] rounded-lg text-[11px] font-bold uppercase transition cursor-pointer"
                              >
                                {t('common:cancel')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => setIsChangingPassword(true)}
                            className="py-1.5 px-3 bg-[#F5F2FD] hover:bg-[#ECE7F3] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#1E1814] dark:text-[#D7C9F7] rounded-xl text-[11px] font-bold transition cursor-pointer"
                          >
                            {t('security.editPassword')}
                          </button>
                        )}
                      </div>

                      {/* E-mail activé */}
                      <div className="flex items-center justify-between pt-2 border-t border-[#F5F2FD] dark:border-[#3A2F27]">
                        <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block font-sans">{t('security.authStatus')}</label>
                        {currentUser.emailVerified ? (
                          <span className="text-[11px] bg-[#EBE4FB] dark:bg-[#5626A8]/40 text-[#6A2FCF] dark:text-[#9B78EA] font-bold px-2.5 py-0.5 rounded-full font-sans">
                            {t('security.verified')}
                          </span>
                        ) : (
                          <span className="text-[11px] bg-[#F5F2FD] dark:bg-[#1E1814] text-[#6B5A48] dark:text-[#8A7A6A] font-bold px-2.5 py-0.5 rounded-full font-sans">
                            {t('security.notVerified')}
                          </span>
                        )}
                      </div>

                      {/* Blocage (liste réelle) */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-[#4A3B2F] uppercase tracking-wider block font-mono">{t('security.blocked')}</label>
                        {renderBlockedList()}
                      </div>
                    </div>
                  </div>
  );
}

/* eslint-disable @typescript-eslint/no-unused-vars */
/**
 * Paramètres > section « AccountSection ».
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

export default function AccountSection({ ctx }: { ctx: LegacySettingsCtx }) {
  const {
    currentUser,
    emailChanged,
    emailLockedUntil,
    emailOtpCode,
    emailOtpSent,
    fmtDate,
    handleCreatePassword,
    handleSaveProfile,
    isAdmin,
    isOwnProfile,
    isSavingProfile,
    localBio,
    localEmail,
    localUsername,
    newPwd,
    newPwdConfirm,
    onLogout,
    profileDirty,
    pwdBusy,
    pwdMsg,
    selectedRoleType,
    setEmailOtpCode,
    setEmailOtpSent,
    setIsSettingsOpen,
    setLocalBio,
    setLocalEmail,
    setLocalUsername,
    setNewPwd,
    setNewPwdConfirm,
    setSelectedRoleType,
    setShowRoleChangeConfirm,
    totalLikes,
    totalReads,
    totalViews,
    usernameLockedUntil,
  } = ctx;
  const { t } = useTranslation('settings');
  return (
                    <div className="space-y-5 animate-scale-up">
                      <p className="text-[11px] text-[#8A7A6A] font-serif leading-relaxed">
                      {t('account.intro')}
                    </p>

                    {/* Section: Modifier le profil */}
                    <div className="space-y-4 bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl shadow-sm">
                      <h4 className="text-[11px] font-black uppercase text-[#3A2F27] dark:text-[#D7C9F7] tracking-wider">
                        {t('account.editProfile')}
                      </h4>
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label className="text-[11px] uppercase font-black tracking-wider text-[#8A7A6A]">{t('account.username')}</label>
                          <input
                            type="text"
                            value={localUsername}
                            onChange={(e) => setLocalUsername(e.target.value)}
                            className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#14100D] dark:text-white px-3 py-2 rounded-xl text-xs focus:border-[#7C3AED] focus:outline-none font-medium"
                          />
                          <p className="text-[11px] text-[#8A7A6A] leading-snug">
                            {isAdmin
                              ? t('account.unrestricted')
                              : usernameLockedUntil
                                ? t('account.usernameLocked', { date: fmtDate(usernameLockedUntil) })
                                : t('account.usernameRule')}
                          </p>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] uppercase font-black tracking-wider text-[#8A7A6A]">{t('account.bio')}</label>
                          <textarea
                            value={localBio}
                            onChange={(e) => setLocalBio(e.target.value)}
                            rows={3}
                            className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#14100D] dark:text-white px-3 py-2 rounded-xl text-xs focus:border-[#7C3AED] focus:outline-none font-medium leading-relaxed"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Section: Mail Update */}
                    <div className="space-y-3 bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl">
                      <h4 className="text-[11px] font-black uppercase text-[#3A2F27] dark:text-[#D7C9F7] tracking-wider">
                        {t('account.email')}
                      </h4>
                      <input
                        type="email"
                        value={localEmail}
                        onChange={(e) => { setLocalEmail(e.target.value); setEmailOtpSent(false); setEmailOtpCode(''); }}
                        className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#14100D] dark:text-white px-3 py-2 rounded-xl text-xs focus:border-[#7C3AED] focus:outline-none font-medium"
                      />
                      {emailChanged && emailOtpSent && !isAdmin && (
                        <div className="space-y-1">
                          <label className="text-[11px] uppercase font-black tracking-wider text-[#8656E6]">{t('account.emailCode')}</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            placeholder="123456"
                            value={emailOtpCode}
                            onChange={(e) => setEmailOtpCode(e.target.value.replace(/\D/g, ''))}
                            className="w-full bg-white dark:bg-[#14100D] border border-[#9B78EA] text-[#14100D] dark:text-white px-3 py-2 rounded-xl text-xs tracking-[0.3em] font-bold focus:border-[#7C3AED] focus:outline-none"
                          />
                          <p className="text-[11px] text-[#8A7A6A] leading-snug">
                            {t('account.emailCodeSent')}
                          </p>
                        </div>
                      )}
                      <p className="text-[11px] text-[#8A7A6A] leading-snug">
                        {isAdmin
                          ? t('account.adminUnrestricted')
                          : emailLockedUntil
                            ? t('account.emailLocked', { date: fmtDate(emailLockedUntil) })
                            : t('account.emailRule')}
                      </p>
                    </div>

                    {/* Bouton de sauvegarde — apparaît dès qu'un champ d'identité change */}
                    {profileDirty && (
                      <button
                        id="save-profile-btn"
                        onClick={handleSaveProfile}
                        disabled={isSavingProfile}
                        className={`w-full py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-[0_2px_10px_rgba(124,58,237,0.10)] ${
                          isSavingProfile
                            ? 'bg-[#9B78EA] text-white cursor-not-allowed'
                            : 'bg-[#7C3AED] hover:bg-[#6A2FCF] text-white cursor-pointer active:scale-[0.99]'
                        }`}
                      >
                        {isSavingProfile ? (
                          <>
                            <span className="w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                            <span>{t('account.saving')}</span>
                          </>
                        ) : (
                          <>
                            <Save className="w-4 h-4" />
                            <span>{t('account.saveChanges')}</span>
                          </>
                        )}
                      </button>
                    )}

                    {/* Section: Type de compte */}
                    <div className="space-y-3 bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl">
                      <h4 className="text-[11px] font-black uppercase text-[#7C3AED] dark:text-[#9B78EA] tracking-wider">
                        {t('account.accountType')}
                      </h4>

                      {currentUser.hasChangedRole ? (
                        <div className="p-3 bg-[#8656E6]/5 dark:bg-[#06060A] border border-[#8656E6]/10 rounded-xl space-y-1">
                          <p className="text-[11px] text-[#14100D] dark:text-[#D7C9F7] font-medium leading-tight">
                            {t('account.roleAlreadyChanged')}
                          </p>
                          <p className="text-[11px] text-[#8A7A6A]">
                            {t('account.roleLocked', { role: t(`common:roles.${currentUser.role === 'Auteur' ? 'author' : currentUser.role === 'Administrateur' ? 'admin' : 'reader'}`) })}
                          </p>
                        </div>
                      ) : currentUser.role === 'Administrateur' ? (
                        <div className="p-3 bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl">
                          <p className="text-[11px] text-[#8A7A6A]">
                            {t('account.roleImposed')}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-[11px] text-[#6B5A48] leading-relaxed">
                            {t('account.chooseRole')} <strong className="text-[#7C3AED] dark:text-[#9B78EA]">{t('account.onlyOnce')}</strong>
                          </p>

                          <div className="space-y-2">
                            {[
                              { id: 'Lecteur', name: t('common:roles.reader'), desc: t('account.readerDesc') },
                              { id: 'Auteur', name: t('common:roles.author'), desc: t('account.authorDesc') }
                            ].map((item) => {
                              const isSelected = selectedRoleType === item.id;
                              return (
                                <button
                                  key={item.id}
                                  onClick={() => setSelectedRoleType(item.id as UserRole)}
                                  className={`w-full text-start p-3 rounded-xl border transition-all cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#7C3AED]/5 dark:bg-[#5626A8]/10 border-[#6A2FCF] text-[#14100D] dark:text-white'
                                      : 'bg-white dark:bg-[#14100D] border-[#ECE7F3] dark:border-[#3A2F27] text-[#4A3B2F] dark:text-[#8A7A6A] hover:bg-[#FAF8FD]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-[11px]">{item.name}</span>
                                    {isSelected && <Check className="w-3.5 h-3.5 text-[#6A2FCF]" />}
                                  </div>
                                  <p className="text-[11px] text-[#6B5A48] dark:text-[#6B5A48] mt-0.5 leading-snug">
                                    {item.desc}
                                  </p>
                                </button>
                              );
                            })}

                            {selectedRoleType !== currentUser.role && (
                              <button
                                onClick={() => setShowRoleChangeConfirm(true)}
                                className="w-full mt-2 py-2 bg-[#7C3AED] hover:bg-[#5626A8] text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition shadow-[0_2px_10px_rgba(124,58,237,0.10)] cursor-pointer"
                              >
                                {t('account.confirmRole')}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* PRIVATE AUDIENCE STATS (Moved from public profile) */}
                    <div className="w-full bg-[#5626A8]/10 to-black/30 p-4 rounded-2xl border border-[#6A2FCF]/20 text-start space-y-3 font-sans">
                      <div className="flex items-center gap-2 text-[11px] font-black uppercase text-[#9B78EA] tracking-wider">
                        <Sliders className="w-4 h-4 text-[#9B78EA] stroke-2" />
                        <span>{t('account.privateStats')}</span>
                      </div>
                      
                      <p className="text-[11px] text-[#8A7A6A] leading-relaxed font-serif">
                        {t('account.privateStatsNote')}
                      </p>

                      <div className="grid grid-cols-2 min-[420px]:grid-cols-4 gap-2 text-center pt-1">
                        <div className="p-2.5 bg-white/70 dark:bg-black/45 rounded-xl border border-[#8656E6]/10 dark:border-white/5">
                          <span className="text-[11px] block text-[#6B5A48] dark:text-[#8A7A6A] uppercase font-bold tracking-wider">{t('account.stats.views')}</span>
                          <span className="font-mono text-sm font-black text-[#9B78EA] block mt-1">{totalViews}</span>
                          <span className="text-[11px] text-[#6B5A48] block leading-tight mt-0.5">{t('account.stats.visits')}</span>
                        </div>

                        <div className="p-2.5 bg-white/70 dark:bg-black/45 rounded-xl border border-[#8656E6]/10 dark:border-white/5">
                          <span className="text-[11px] block text-[#6B5A48] dark:text-[#8A7A6A] uppercase font-bold tracking-wider">{t('account.stats.reads')}</span>
                          <span className="font-mono text-sm font-black text-[#9B78EA] block mt-1">{totalReads}</span>
                          <span className="text-[11px] text-[#6B5A48] block leading-tight mt-0.5">{t('account.stats.finished')}</span>
                        </div>

                        <div className="p-2.5 bg-white/70 dark:bg-black/45 rounded-xl border border-[#8656E6]/10 dark:border-white/5">
                          <span className="text-[11px] block text-[#6B5A48] dark:text-[#8A7A6A] uppercase font-bold tracking-wider">{t('account.stats.mentions')}</span>
                          <span className="font-mono text-sm font-black text-rose-400 block mt-1">{totalLikes}</span>
                          <span className="text-[11px] text-[#6B5A48] block leading-tight mt-0.5">{t('account.stats.votes')}</span>
                        </div>

                        <div className="p-2.5 bg-white/70 dark:bg-black/45 rounded-xl border border-[#8656E6]/10 dark:border-white/5">
                          <span className="text-[11px] block text-[#6B5A48] dark:text-[#8A7A6A] uppercase font-bold tracking-wider">{t('account.stats.loyalty')}</span>
                          <span className="font-mono text-sm font-black text-[#9B78EA] block mt-1">
                            {totalViews > 0 ? ((totalReads / totalViews) * 100).toFixed(1) : "0.0"}%
                          </span>
                          <span className="text-[11px] text-[#6B5A48] block leading-tight mt-0.5">{t('account.stats.completion')}</span>
                        </div>
                      </div>
                    </div>

                    {/* Section: Créer un mot de passe (comptes Google sans MDP).
                        Permet ensuite la connexion par e-mail + mot de passe. */}
                    {isOwnProfile && currentUser.hasPassword === false && (
                      <div className="p-4 bg-[#8656E6]/5 border border-[#8656E6]/15 rounded-2xl space-y-2.5">
                        <div className="space-y-0.5">
                          <span className="text-[11px] font-black uppercase text-[#7C3AED] dark:text-[#9B78EA] tracking-wider flex items-center gap-1.5">
                            <KeyRound className="w-3.5 h-3.5" /> {t('account.createPassword')}
                          </span>
                          <span className="text-[11px] text-[#6B5A48] block font-medium leading-snug">
                            {t('account.createPasswordDesc')}
                          </span>
                        </div>
                        <input
                          type="password"
                          value={newPwd}
                          onChange={(e) => setNewPwd(e.target.value)}
                          placeholder={t('security.newPassword')}
                          autoComplete="new-password"
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#8656E6] dark:text-white"
                        />
                        <input
                          type="password"
                          value={newPwdConfirm}
                          onChange={(e) => setNewPwdConfirm(e.target.value)}
                          placeholder={t('account.confirmPassword')}
                          autoComplete="new-password"
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#8656E6] dark:text-white"
                        />
                        {pwdMsg && (
                          <p className={`text-[11px] font-bold ${pwdMsg.type === 'ok' ? 'text-[#7C3AED] dark:text-[#9B78EA]' : 'text-red-600 dark:text-red-400'}`}>
                            {pwdMsg.type === 'ok' ? '✓ ' : ''}{pwdMsg.text}
                          </p>
                        )}
                        <button
                          onClick={handleCreatePassword}
                          disabled={pwdBusy}
                          className="w-full py-2 bg-[#7C3AED] hover:bg-[#6A2FCF] disabled:opacity-60 text-white rounded-xl text-[11px] font-black uppercase tracking-widest transition cursor-pointer"
                        >
                          {pwdBusy ? t('account.creating') : t('account.createPasswordAction')}
                        </button>
                      </div>
                    )}

                    {/* Section: Déconnexion (garde la session sinon persistante) */}
                    <div className="p-4 bg-[#FAF8FD] dark:bg-[#1E1814]/40 border border-[#ECE7F3]/60 dark:border-[#3A2F27] rounded-2xl flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <span className="text-[11px] font-black uppercase text-[#4A3B2F] dark:text-[#D7C9F7] tracking-wider block">{t('account.session')}</span>
                        <span className="text-[11px] text-[#6B5A48] block font-medium">{t('account.sessionDesc')}</span>
                      </div>
                      <button
                        id="settings-logout-btn"
                        onClick={() => {
                          if (window.confirm(t('account.logoutConfirm'))) {
                            setIsSettingsOpen(false);
                            onLogout?.();
                          }
                        }}
                        className="shrink-0 whitespace-nowrap py-2 px-3 bg-[#ECE7F3] hover:bg-[#D7C9F7] dark:bg-[#1E1814] dark:hover:bg-[#3A2F27] text-[#3A2F27] dark:text-[#F5F2FD] rounded-xl text-[11px] font-black uppercase tracking-wider transition cursor-pointer flex items-center gap-1.5"
                      >
                        <LogOut className="w-3.5 h-3.5" /> {t('nav:menu.logout')}
                      </button>
                    </div>

                    {/* Section: Supprimer le compte */}
                    <div className="p-4 bg-red-500/5 border border-red-500/10 rounded-2xl flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <span className="text-[11px] font-black uppercase text-red-500 tracking-wider block">{t('account.dangerZone')}</span>
                        <span className="text-[11px] text-[#6B5A48] block font-medium">{t('account.dangerDesc')}</span>
                      </div>
                      <button
                        onClick={async () => {
                          const confirmDelete = window.confirm(t('data.deleteConfirm'));
                          if (!confirmDelete) return;
                          try {
                            const res = await fetch(`/api/users/${currentUser.id}`, {
                              method: 'DELETE',
                              headers: authHeaders(),
                            });
                            if (!res.ok && res.status !== 204) {
                              const data = await res.json().catch(() => ({}));
                              throw new Error(data.error || t('data.httpError', { status: res.status }));
                            }
                            setIsSettingsOpen(false);
                            onLogout?.();
                            alert(t('data.deleted'));
                          } catch (err: any) {
                            alert(t('data.deleteFailed', { reason: err.message || t('data.serverError') }));
                          }
                        }}
                        className="shrink-0 whitespace-nowrap py-2 px-3 bg-red-650 hover:bg-red-750 text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition cursor-pointer"
                      >
                        {t('common:delete')}
                      </button>
                    </div>

                    {/* Liens légaux (requis stores) */}
                    <div className="flex items-center justify-center gap-3 pt-1 text-[11px] text-[#8A7A6A]">
                      <a href="/privacy.html" target="_blank" rel="noreferrer" className="hover:text-[#8656E6] underline">{t('nav:menu.privacy')}</a>
                      <span>·</span>
                      <a href="/terms.html" target="_blank" rel="noreferrer" className="hover:text-[#8656E6] underline">{t('sections.terms.title')}</a>
                    </div>
                  </div>
  );
}

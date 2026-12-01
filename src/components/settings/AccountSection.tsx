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
  return (
                    <div className="space-y-5 animate-scale-up">
                      <p className="text-[11px] text-[#8A7A6A] font-serif leading-relaxed">
                      Ton nom, ton e-mail et ton type de compte.
                    </p>

                    {/* Section: Modifier le profil */}
                    <div className="space-y-4 bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl shadow-sm">
                      <h4 className="text-[11px] font-black uppercase text-[#3A2F27] dark:text-[#D7C9F7] tracking-wider">
                        Modifier le profil
                      </h4>
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label className="text-[11px] uppercase font-black tracking-wider text-[#8A7A6A]">Nom d'utilisateur</label>
                          <input
                            type="text"
                            value={localUsername}
                            onChange={(e) => setLocalUsername(e.target.value)}
                            className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#14100D] dark:text-white px-3 py-2 rounded-xl text-xs focus:border-[#7C3AED] focus:outline-none font-medium"
                          />
                          <p className="text-[11px] text-[#8A7A6A] leading-snug">
                            {isAdmin
                              ? 'Modification sans restriction.'
                              : usernameLockedUntil
                                ? `Modifiable à partir du ${fmtDate(usernameLockedUntil)} (1 fois / 30 jours).`
                                : 'Modifiable une seule fois tous les 30 jours.'}
                          </p>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] uppercase font-black tracking-wider text-[#8A7A6A]">Biographie (Présentation)</label>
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
                        Adresse E-mail
                      </h4>
                      <input
                        type="email"
                        value={localEmail}
                        onChange={(e) => { setLocalEmail(e.target.value); setEmailOtpSent(false); setEmailOtpCode(''); }}
                        className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#14100D] dark:text-white px-3 py-2 rounded-xl text-xs focus:border-[#7C3AED] focus:outline-none font-medium"
                      />
                      {emailChanged && emailOtpSent && !isAdmin && (
                        <div className="space-y-1">
                          <label className="text-[11px] uppercase font-black tracking-wider text-[#8656E6]">Code de confirmation reçu par e-mail</label>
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
                            Un code à 6 chiffres a été envoyé à la nouvelle adresse pour prouver qu'elle t'appartient.
                          </p>
                        </div>
                      )}
                      <p className="text-[11px] text-[#8A7A6A] leading-snug">
                        {isAdmin
                          ? 'Administrateur : modification sans restriction.'
                          : emailLockedUntil
                            ? `Modifiable à partir du ${fmtDate(emailLockedUntil)} (1 fois / 90 jours).`
                            : 'Modifiable une seule fois tous les 90 jours. Un code de confirmation sera envoyé à la nouvelle adresse.'}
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
                            <span>Enregistrement…</span>
                          </>
                        ) : (
                          <>
                            <Save className="w-4 h-4" />
                            <span>Enregistrer les modifications</span>
                          </>
                        )}
                      </button>
                    )}

                    {/* Section: Type de compte */}
                    <div className="space-y-3 bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl">
                      <h4 className="text-[11px] font-black uppercase text-[#7C3AED] dark:text-[#9B78EA] tracking-wider">
                        Type de compte
                      </h4>

                      {currentUser.hasChangedRole ? (
                        <div className="p-3 bg-[#8656E6]/5 dark:bg-[#06060A] border border-[#8656E6]/10 rounded-xl space-y-1">
                          <p className="text-[11px] text-[#14100D] dark:text-[#D7C9F7] font-medium leading-tight">
                            Tu as déjà utilisé ton unique changement.
                          </p>
                          <p className="text-[11px] text-[#8A7A6A]">
                            Chaque compte Plume est verrouillé sur son type définitif (actuellement : {displayRole(currentUser.role)}) pour préserver l'équilibre de sa bibliographie.
                          </p>
                        </div>
                      ) : currentUser.role === 'Administrateur' ? (
                        <div className="p-3 bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl">
                          <p className="text-[11px] text-[#8A7A6A]">
                            Ce type de compte est imposé pour ce compte.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-[11px] text-[#6B5A48] leading-relaxed">
                            Choisis ton type de compte. <strong className="text-[#7C3AED] dark:text-[#9B78EA]">Cette action n'est réalisable qu'une seule fois !</strong>
                          </p>

                          <div className="space-y-2">
                            {[
                              { id: 'Lecteur', name: 'Lecteur', desc: 'Découvrir en lecture et rédiger des commentaires.' },
                              { id: 'Auteur', name: 'Auteur', desc: 'Composer et publier des récits officiels.' }
                            ].map((item) => {
                              const isSelected = selectedRoleType === item.id;
                              return (
                                <button
                                  key={item.id}
                                  onClick={() => setSelectedRoleType(item.id as UserRole)}
                                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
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
                                Confirmer la modification unique
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* PRIVATE AUDIENCE STATS (Moved from public profile) */}
                    <div className="w-full bg-[#5626A8]/10 to-black/30 p-4 rounded-2xl border border-[#6A2FCF]/20 text-left space-y-3 font-sans">
                      <div className="flex items-center space-x-2 text-[11px] font-black uppercase text-[#9B78EA] tracking-wider">
                        <Sliders className="w-4 h-4 text-[#9B78EA] stroke-2" />
                        <span>Mes statistiques privées</span>
                      </div>
                      
                      <p className="text-[11px] text-[#8A7A6A] leading-relaxed font-serif">
                        Ces chiffres ne sont visibles que par toi.
                      </p>

                      <div className="grid grid-cols-2 min-[420px]:grid-cols-4 gap-2 text-center pt-1">
                        <div className="p-2.5 bg-white/70 dark:bg-black/45 rounded-xl border border-[#8656E6]/10 dark:border-white/5">
                          <span className="text-[11px] block text-[#6B5A48] dark:text-[#8A7A6A] uppercase font-bold tracking-wider">Vues</span>
                          <span className="font-mono text-sm font-black text-[#9B78EA] block mt-1">{totalViews}</span>
                          <span className="text-[11px] text-[#6B5A48] block leading-tight mt-0.5">Visites</span>
                        </div>

                        <div className="p-2.5 bg-white/70 dark:bg-black/45 rounded-xl border border-[#8656E6]/10 dark:border-white/5">
                          <span className="text-[11px] block text-[#6B5A48] dark:text-[#8A7A6A] uppercase font-bold tracking-wider">Lectures</span>
                          <span className="font-mono text-sm font-black text-[#9B78EA] block mt-1">{totalReads}</span>
                          <span className="text-[11px] text-[#6B5A48] block leading-tight mt-0.5">Finition</span>
                        </div>

                        <div className="p-2.5 bg-white/70 dark:bg-black/45 rounded-xl border border-[#8656E6]/10 dark:border-white/5">
                          <span className="text-[11px] block text-[#6B5A48] dark:text-[#8A7A6A] uppercase font-bold tracking-wider">Mentions</span>
                          <span className="font-mono text-sm font-black text-rose-400 block mt-1">{totalLikes}</span>
                          <span className="text-[11px] text-[#6B5A48] block leading-tight mt-0.5">Votes</span>
                        </div>

                        <div className="p-2.5 bg-white/70 dark:bg-black/45 rounded-xl border border-[#8656E6]/10 dark:border-white/5">
                          <span className="text-[11px] block text-[#6B5A48] dark:text-[#8A7A6A] uppercase font-bold tracking-wider">Fidélité</span>
                          <span className="font-mono text-sm font-black text-[#9B78EA] block mt-1">
                            {totalViews > 0 ? ((totalReads / totalViews) * 100).toFixed(1) : "0.0"}%
                          </span>
                          <span className="text-[11px] text-[#6B5A48] block leading-tight mt-0.5">Complétion</span>
                        </div>
                      </div>
                    </div>

                    {/* Section: Créer un mot de passe (comptes Google sans MDP).
                        Permet ensuite la connexion par e-mail + mot de passe. */}
                    {isOwnProfile && currentUser.hasPassword === false && (
                      <div className="p-4 bg-[#8656E6]/5 border border-[#8656E6]/15 rounded-2xl space-y-2.5">
                        <div className="space-y-0.5">
                          <span className="text-[11px] font-black uppercase text-[#7C3AED] dark:text-[#9B78EA] tracking-wider flex items-center gap-1.5">
                            <KeyRound className="w-3.5 h-3.5" /> Créer un mot de passe
                          </span>
                          <span className="text-[11px] text-[#6B5A48] block font-medium leading-snug">
                            Ton compte a été créé avec Google. Ajoute un mot de passe pour aussi te connecter par e-mail.
                          </span>
                        </div>
                        <input
                          type="password"
                          value={newPwd}
                          onChange={(e) => setNewPwd(e.target.value)}
                          placeholder="Nouveau mot de passe"
                          autoComplete="new-password"
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#8656E6] dark:text-white"
                        />
                        <input
                          type="password"
                          value={newPwdConfirm}
                          onChange={(e) => setNewPwdConfirm(e.target.value)}
                          placeholder="Confirmer le mot de passe"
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
                          {pwdBusy ? 'Création…' : 'Créer le mot de passe'}
                        </button>
                      </div>
                    )}

                    {/* Section: Déconnexion (garde la session sinon persistante) */}
                    <div className="p-4 bg-[#FAF8FD] dark:bg-[#1E1814]/40 border border-[#ECE7F3]/60 dark:border-[#3A2F27] rounded-2xl flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <span className="text-[11px] font-black uppercase text-[#4A3B2F] dark:text-[#D7C9F7] tracking-wider block">Session</span>
                        <span className="text-[11px] text-[#6B5A48] block font-medium">Te déconnecter de cet appareil.</span>
                      </div>
                      <button
                        id="settings-logout-btn"
                        onClick={() => {
                          if (window.confirm('Se déconnecter de PLUME sur cet appareil ?')) {
                            setIsSettingsOpen(false);
                            onLogout?.();
                          }
                        }}
                        className="shrink-0 whitespace-nowrap py-2 px-3 bg-[#ECE7F3] hover:bg-[#D7C9F7] dark:bg-[#1E1814] dark:hover:bg-[#3A2F27] text-[#3A2F27] dark:text-[#F5F2FD] rounded-xl text-[11px] font-black uppercase tracking-wider transition cursor-pointer flex items-center gap-1.5"
                      >
                        <LogOut className="w-3.5 h-3.5" /> Déconnexion
                      </button>
                    </div>

                    {/* Section: Supprimer le compte */}
                    <div className="p-4 bg-red-500/5 border border-red-500/10 rounded-2xl flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <span className="text-[11px] font-black uppercase text-red-500 tracking-wider block">Zone dangereuse</span>
                        <span className="text-[11px] text-[#6B5A48] block font-medium">Toutes tes données Plume seront effacées pour toujours.</span>
                      </div>
                      <button
                        onClick={async () => {
                          const confirmDelete = window.confirm("ATTENTION : Veux-tu vraiment supprimer ton compte Plume pour toujours ? Cette opération est irréversible.");
                          if (!confirmDelete) return;
                          try {
                            const res = await fetch(`/api/users/${currentUser.id}`, {
                              method: 'DELETE',
                              headers: authHeaders(),
                            });
                            if (!res.ok && res.status !== 204) {
                              const data = await res.json().catch(() => ({}));
                              throw new Error(data.error || `Erreur ${res.status}`);
                            }
                            setIsSettingsOpen(false);
                            onLogout?.();
                            alert("Ton compte et tes données ont été supprimés. Au revoir !");
                          } catch (err: any) {
                            alert(`La suppression a échoué : ${err.message || 'erreur serveur'}. Réessayez plus tard.`);
                          }
                        }}
                        className="shrink-0 whitespace-nowrap py-2 px-3 bg-red-650 hover:bg-red-750 text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition cursor-pointer"
                      >
                        Supprimer
                      </button>
                    </div>

                    {/* Liens légaux (requis stores) */}
                    <div className="flex items-center justify-center gap-3 pt-1 text-[11px] text-[#8A7A6A]">
                      <a href="/privacy.html" target="_blank" rel="noreferrer" className="hover:text-[#8656E6] underline">Confidentialité</a>
                      <span>·</span>
                      <a href="/terms.html" target="_blank" rel="noreferrer" className="hover:text-[#8656E6] underline">Conditions d'utilisation</a>
                    </div>
                  </div>
  );
}

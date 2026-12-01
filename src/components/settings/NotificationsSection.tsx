/* eslint-disable @typescript-eslint/no-unused-vars */
/**
 * Paramètres > section « NotificationsSection ».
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

export default function NotificationsSection({ ctx }: { ctx: LegacySettingsCtx }) {
  const {
    enablePush,
    notifCats,
    pushPerm,
    soundCfg,
    toggleNotifCat,
    toggleSoundType,
    updateSound,
  } = ctx;
  return (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[11px] text-[#8A7A6A] font-serif leading-relaxed">
                      Choisis les notifications que tu reçois.
                    </p>

                    {/* Autorisation push (navigateur / PWA) */}
                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Notifications push</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Recevoir les alertes même app fermée (web / PWA installée).</span>
                        </div>
                        {pushPerm === 'granted' ? (
                          <span className="text-[11px] font-black uppercase tracking-wide text-[#7C3AED] shrink-0">Activées</span>
                        ) : pushPerm === 'denied' ? (
                          <span className="text-[11px] text-[#8A7A6A] shrink-0 text-right max-w-[120px]">Bloquées : autorise-les dans le navigateur</span>
                        ) : (
                          <button onClick={enablePush} className="shrink-0 text-[11px] font-black uppercase tracking-wide bg-[#7C3AED] hover:bg-[#6A2FCF] text-white px-3 py-1.5 rounded-lg">Activer</button>
                        )}
                      </div>
                    </div>

                    {/* Sons de notification */}
                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-3.5">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Sons de notification</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Active ou coupe les sons, et règle le volume.</span>
                        </div>
                        <input type="checkbox" role="switch" checked={soundCfg.enabled} onChange={(e) => updateSound({ enabled: e.target.checked })} className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer" />
                      </div>

                      {soundCfg.enabled && (
                        <>
                          <div className="flex items-center gap-3">
                            <span className="text-[11px] text-[#6B5A48] w-14 shrink-0">Volume</span>
                            <input type="range" min={0} max={1} step={0.05} value={soundCfg.volume} onChange={(e) => updateSound({ volume: parseFloat(e.target.value) })} className="flex-1 accent-[#7C3AED]" />
                          </div>

                          {([
                            { k: 'message', label: 'Message privé' },
                            { k: 'reply', label: 'Réponse / commentaire' },
                            { k: 'groupInvite', label: 'Invitation à un groupe' },
                            { k: 'achievement', label: 'Succès débloqué' },
                          ] as { k: NotifType; label: string }[]).map((row) => (
                            <div key={row.k} className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-[#3A2F27] dark:text-[#ECE7F3]">{row.label}</span>
                              <div className="flex items-center gap-2 shrink-0">
                                <button type="button" onClick={() => playNotificationSound(row.k, true)} className="text-[11px] font-bold uppercase tracking-wide text-[#7C3AED] hover:text-[#6A2FCF] px-2 py-1 rounded-lg hover:bg-[#8656E6]/10">Tester</button>
                                <input type="checkbox" role="switch" checked={soundCfg.types[row.k]} onChange={(e) => toggleSoundType(row.k, e.target.checked)} className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer" />
                              </div>
                            </div>
                          ))}
                        </>
                      )}
                    </div>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-4">
                      
                      {/* Auteurs suivis */}
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Nouveaux chapitres d'auteurs suivis</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Recevoir une alerte lors d'un nouveau chapitre.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={notifCats.newChapters}
                          onChange={(e) => toggleNotifCat('newChapters', e.target.checked)}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Commentaires */}
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Commentaires reçus</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Recevoir une notification pour chaque commentaire sur ton histoire.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={notifCats.comments}
                          onChange={(e) => toggleNotifCat('comments', e.target.checked)}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Réponses */}
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Réponses aux commentaires</label>
                          <span className="text-[11px] text-[#6B5A48] block font-medium">Quand quelqu'un répond à ton message.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={notifCats.replies}
                          onChange={(e) => toggleNotifCat('replies', e.target.checked)}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Abonnés */}
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Nouveaux abonnés</label>
                          <span className="text-[11px] text-[#6B5A48] block font-medium">Recevoir des encouragements quand un nouveau lecteur te suit.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={notifCats.followers}
                          onChange={(e) => toggleNotifCat('followers', e.target.checked)}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Accomplissements */}
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Accomplissements débloqués</label>
                          <span className="text-[11px] text-[#6B5A48] block font-medium">Fêter de nouveaux insignes ou accomplissements débloqués.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={notifCats.achievements}
                          onChange={(e) => toggleNotifCat('achievements', e.target.checked)}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Messages privés */}
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Messages privés</label>
                          <span className="text-[11px] text-[#6B5A48] block font-medium">Alerte enveloppe lorsqu'un nouveau message d'écrivain est reçu.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={notifCats.dms}
                          onChange={(e) => toggleNotifCat('dms', e.target.checked)}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
  );
}

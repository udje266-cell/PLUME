/* eslint-disable @typescript-eslint/no-unused-vars */
/**
 * Paramètres > section « WritingSection ».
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

export default function WritingSection({ ctx }: { ctx: LegacySettingsCtx }) {
  const {
    currentUser,
    onUpdateProfile,
    stories,
  } = ctx;
  return (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[11px] text-[#8A7A6A] font-serif leading-relaxed">
                      Paramètres du pupitre créateur d'histoire. Paramétrez les automatismes de composition.
                    </p>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-4">
                      
                      {/* Brouillons en cours */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Statut des Brouillons</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Réseau d'oeuvres archivées ou non-publiées.</span>
                        </div>
                        {(() => {
                          const draftCount = stories.filter((s) => s.authorId === currentUser.id && s.status === 'Brouillon').length;
                          return (
                            <span className="text-[11px] bg-[#8656E6]/10 text-[#7C3AED] px-2 py-0.5 rounded-full font-bold">
                              {draftCount} brouillon{draftCount > 1 ? 's' : ''} sauvegardé{draftCount > 1 ? 's' : ''}
                            </span>
                          );
                        })()}
                      </div>

                      {/* Confirmation suppression */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Confirmation avant suppression</label>
                          <span className="text-[11px] text-[#6B5A48] block font-medium">Exiger une double validation authentifiée avant de supprimer tes chapitres ou histoires.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.confirmDeleteStory ?? true}
                          onChange={(e) => {
                            onUpdateProfile({ confirmDeleteStory: e.target.checked });
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Gestion rapide des Histoires */}
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[11px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">Vue globale du pupitre</span>
                        <div className="grid grid-cols-2 gap-2 text-center">
                          <div className="p-3 bg-white dark:bg-[#14100D] rounded-xl border border-[#ECE7F3] dark:border-[#3A2F27]">
                            <span className="block text-lg font-serif font-black text-[#7C3AED] leading-tight">
                              {stories.filter(s => s.authorId === currentUser.id && s.status === 'Publié').length}
                            </span>
                            <span className="text-[11px] text-[#8A7A6A] uppercase font-bold">Publiées</span>
                          </div>
                          <div className="p-3 bg-white dark:bg-[#14100D] rounded-xl border border-[#ECE7F3] dark:border-[#3A2F27]">
                            <span className="block text-lg font-serif font-black text-[#7C3AED] leading-tight">
                              {stories.filter(s => s.authorId === currentUser.id && s.status === 'Brouillon').length}
                            </span>
                            <span className="text-[11px] text-[#8A7A6A] uppercase font-bold font-serif">Brouillons</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
  );
}

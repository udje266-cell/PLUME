/* eslint-disable @typescript-eslint/no-unused-vars */
/**
 * Paramètres > section « ReadingSection ».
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

export default function ReadingSection({ ctx }: { ctx: LegacySettingsCtx }) {
  const {
    currentUser,
    onUpdateProfile,
    setShowStatusToast,
  } = ctx;
  return (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[11px] text-[#8A7A6A] font-serif leading-relaxed">
                      Taille du texte, police et thème de lecture.
                    </p>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-4">
                      
                      {/* Thème de lecture du texte */}
                      <div className="space-y-1.5 flex-col flex">
                        <label className="text-[11px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">Thème de rendu liseuse</label>
                        <div className="grid grid-cols-3 gap-2">
                          {['Clair', 'Sombre', 'Sépia'].map((themeName) => {
                            const isSel = (currentUser.readingTheme ?? 'Sombre') === themeName;
                            return (
                              <button
                                key={themeName}
                                onClick={() => {
                                  onUpdateProfile({ readingTheme: themeName });
                                  setShowStatusToast(`Thème liseuse défini sur ${themeName}`);
                                  setTimeout(() => setShowStatusToast(null), 2500);
                                }}
                                className={`py-1.5 px-3 rounded-xl text-[11px] uppercase tracking-wide font-black border transition cursor-pointer ${
                                  isSel 
                                    ? 'bg-[#7C3AED] text-white border-[#7C3AED]' 
                                    : 'bg-white dark:bg-[#14100D] text-[#3A2F27] dark:text-[#D7C9F7] border-[#ECE7F3] dark:border-[#3A2F27] hover:bg-[#F5F2FD]'
                                }`}
                              >
                                {themeName}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Taille du texte */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">Taille de police</label>
                        <select 
                          value={currentUser.readingFontSize ?? 'Standard'}
                          onChange={(e) => {
                            onUpdateProfile({ readingFontSize: e.target.value });
                          }}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs px-3 py-2 rounded-xl focus:outline-none"
                        >
                          <option value="Petit">Petite (12px)</option>
                          <option value="Standard">Standard (15px)</option>
                          <option value="Grand">Grande (18px)</option>
                          <option value="Tres Grand">Très Grande (22px)</option>
                        </select>
                      </div>

                      {/* Police de lecture */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">Famille typographique</label>
                        <select 
                          value={currentUser.readingFontFamily ?? 'Sans-Serif'}
                          onChange={(e) => {
                            onUpdateProfile({ readingFontFamily: e.target.value });
                          }}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs px-3 py-2 rounded-xl focus:outline-none"
                        >
                          <option value="Sans-Serif">Sans-Serif (Inter - Moderne)</option>
                          <option value="Serif">Serif (Playfair - Littéraire)</option>
                          <option value="Monospace">Monospace (JetBrains - Technique)</option>
                        </select>
                      </div>

                      {/* Mode Plein Écran */}
                      <div className="flex items-center justify-between pt-1.5 pb-2 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Cacher la barre d'onglets (Plein écran)</label>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.readingFullscreen ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ readingFullscreen: e.target.checked });
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Historique de lecture */}
                      <div className="space-y-2 pt-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-[#4A3B2F] uppercase tracking-wider block font-mono">Historique de lecture</label>
                          <button
                            onClick={async () => {
                              if (!window.confirm("Effacer tout ton historique de lecture ? C'est définitif.")) return;
                              try {
                                const res = await fetch('/api/me/history', { method: 'DELETE', headers: authHeaders() });
                                if (!res.ok && res.status !== 204) throw new Error(`history ${res.status}`);
                                window.dispatchEvent(new CustomEvent('plume:history-cleared'));
                                setShowStatusToast("Historique de lecture effacé !");
                              } catch (e) {
                                console.error('[PLUME] Effacement historique :', e);
                                setShowStatusToast("Échec de l'effacement. Réessayez.");
                              }
                              setTimeout(() => setShowStatusToast(null), 2500);
                            }}
                            className="text-[11px] uppercase font-black text-[#7C3AED] hover:text-[#5626A8] font-serif cursor-pointer"
                          >
                            Effacer tout l’historique
                          </button>
                        </div>
                        <p className="text-[11px] text-[#8A7A6A] italic">Ton historique de lecture est privé : toi seul le vois.</p>
                      </div>
                    </div>
                  </div>
  );
}

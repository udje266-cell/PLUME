/* eslint-disable @typescript-eslint/no-unused-vars */
/**
 * Paramètres > section « HelpSection ».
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

export default function HelpSection({ ctx }: { ctx: LegacySettingsCtx }) {
  const {
    expandedLegalSection,
    helpProblemText,
    setExpandedLegalSection,
    setHelpProblemText,
    setShowStatusToast,
  } = ctx;
  return (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[11px] text-[#8A7A6A] font-serif leading-relaxed">
                      Mentions légales, assistance et fiches d'aide de l'application Plume.
                    </p>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-4">
                      
                      {/* Signaler un problème */}
                      <div className="space-y-2 pb-1 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27] flex flex-col items-start gap-1">
                        <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block font-sans">Signaler un problème technique</label>
                        <textarea 
                          placeholder="Décrivez le problème rencontré sur l'interface..."
                          value={helpProblemText}
                          onChange={(e) => setHelpProblemText(e.target.value)}
                          rows={2}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#D7C9F7] dark:border-[#3A2F27] text-xs px-2.5 py-2 rounded-xl text-[#1E1814] dark:text-[#ECE7F3] outline-none focus:border-[#7C3AED]"
                        />
                        <button
                          onClick={() => {
                            if (helpProblemText.trim()) {
                              const text = helpProblemText.trim();
                              fetch('/api/support/report', {
                                method: 'POST',
                                headers: authHeaders({ 'Content-Type': 'application/json' }),
                                body: JSON.stringify({ text, device: navigator.userAgent }),
                              })
                                .then(async (r) => {
                                  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
                                  setHelpProblemText('');
                                  setShowStatusToast('Merci ! Ton rapport a été envoyé à l’équipe PLUME.');
                                  setTimeout(() => setShowStatusToast(null), 3500);
                                })
                                .catch((err) => alert(`Le rapport n'a pas pu être envoyé : ${err.message || 'connexion'}. Réessaie.`));
                            } else {
                              alert("Veuillez saisir une explication avant d'envoyer.");
                            }
                          }}
                          className="py-1 px-3 bg-[#7C3AED] hover:bg-[#5626A8] text-white rounded-lg text-[11px] font-black uppercase transition cursor-pointer"
                        >
                          Envoyer au support
                        </button>
                      </div>

                      {/* Rubrique d'Aide */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Foire Aux Questions (Aide)</label>
                          <button
                            onClick={() => setExpandedLegalSection(expandedLegalSection === 'help' ? null : 'help')}
                            className="text-[#7C3AED] dark:text-[#9B78EA] text-[11px] font-black uppercase cursor-pointer"
                          >
                            {expandedLegalSection === 'help' ? 'Cacher' : 'Consulter'}
                          </button>
                        </div>
                        {expandedLegalSection === 'help' && (
                          <div className="space-y-2 pt-1 font-serif text-[11px] text-[#4A3B2F] bg-white dark:bg-[#14100D] p-2.5 rounded-lg border border-[#7C3AED]/10">
                            <p><strong>Q : Comment puis-je ajouter un livre ?</strong><br/>R : Accédez à l'onglet "Écriture" (si votre compte est Auteur) et cliquez sur l'icône de plume.</p>
                            <p><strong>Q : Les lecteurs voient-ils qui je suis ?</strong><br/>R : Oui, mais vous pouvez rendre votre profil privé ou masquer vos abonnés dans l'onglet "Confidentialité".</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
  );
}

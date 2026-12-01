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
  return (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[11px] text-[#8A7A6A] font-serif leading-relaxed">
                      Choisis ce que les autres voient de ton activité.
                    </p>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl shadow-sm space-y-4">
                      
                      {/* Profil Privé */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Profil privé</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Seuls les abonnés que tu acceptes verront tes commentaires et favoris.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.privateProfile ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ privateProfile: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Profil passé en Privé !" : "Profil de nouveau Public !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mes abonnés */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher mes abonnés</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Permettre aux autres utilisateurs de voir la liste de mes abonnés.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showFollowers ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showFollowers: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Abonnés visibles publiquement !" : "Abonnés masqués (Privés) !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mes suivis */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher mes suivis</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Permettre aux autres utilisateurs de parcourir mes abonnements d'auteurs.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showFollowing ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showFollowing: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Suivis visibles publiquement !" : "Suivis masqués (Privés) !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mes amis */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher mes amis</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Permettre aux autres utilisateurs de voir la liste de mes amis.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showFriends ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showFriends: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Amis visibles publiquement !" : "Amis masqués (Privés) !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mes mentions */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher mes mentions</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Permettre aux autres utilisateurs de voir mes mentions reçues.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showMentions ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showMentions: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Mentions visibles publiquement !" : "Mentions masquées (Privées) !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher le nombre de livres lus */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Partager mes lectures</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Partager ta lecture en direct et ton nombre de livres terminés. Le partage reste désactivé sur un profil privé.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showBooksRead ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showBooksRead: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Partage des lectures activé !" : "Partage des lectures désactivé !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher le nombre de livres écrits */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher le nombre de livres écrits</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Afficher sur ton profil le nombre de livres que tu as écrits.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showBooksWritten ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showBooksWritten: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Affichage du livre écrits activé !" : "Affichage du livre écrits désactivé !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher le palmarès / les niveaux */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher mon palmarès</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Afficher ton niveau et tes trophées sur ton profil public. (Visible par défaut)</span>
                        </div>
                        <input
                          type="checkbox" role="switch"
                          checked={currentUser.showPalmares ?? true}
                          onChange={(e) => {
                            onUpdateProfile({ showPalmares: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Palmarès rendu public !" : "Palmarès masqué !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mon sexe */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher mon sexe</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Afficher ton genre sur ton profil.</span>
                        </div>
                        <input
                          type="checkbox" role="switch"
                          checked={currentUser.showGender ?? true}
                          onChange={(e) => {
                            onUpdateProfile({ showGender: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Sexe rendu public !" : "Sexe masqué !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher ma popularité Plume (auteurs uniquement) */}
                      {(currentUser.role === 'Auteur' || currentUser.role === 'Administrateur') && (
                        <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                          <div className="space-y-0.5 pr-4">
                            <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher ma popularité Plume</label>
                            <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Afficher ton niveau de popularité sur ton profil (lectures, mentions, abonnés). (Visible par défaut)</span>
                          </div>
                          <input
                            type="checkbox" role="switch"
                            checked={currentUser.showPlumePopularity ?? true}
                            onChange={(e) => {
                              onUpdateProfile({ showPlumePopularity: e.target.checked });
                              setShowStatusToast(e.target.checked ? "Popularité Plume rendue publique !" : "Popularité Plume masquée !");
                              setTimeout(() => setShowStatusToast(null), 2550);
                            }}
                            className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                          />
                        </div>
                      )}

                      {/* Vitrine des succès (étagère à trophées) */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher la vitrine de mes succès</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Afficher sur ton profil les 3 trophées que tu mets en avant. (Visible par défaut)</span>
                        </div>
                        <input
                          type="checkbox" role="switch"
                          checked={showcaseEnabled}
                          onChange={(e) => {
                            toggleShowcaseEnabled(e.target.checked);
                            setShowStatusToast(e.target.checked ? "Vitrine des succès activée !" : "Vitrine des succès masquée !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Messages Privés */}
                      <div className="flex items-center justify-between pb-3 border-b border-[#F5F2FD] dark:border-[#14100D]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Autoriser les messages privés</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Permettre aux visiteurs d'engager une discussion par messagerie interne.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.allowMessages ?? true}
                          onChange={(e) => {
                            onUpdateProfile({ allowMessages: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Messages privés activés !" : "Messages privés restreints !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Qui peut me suivre */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#8A7A6A] uppercase tracking-widest block font-mono">Qui peut me suivre</label>
                        <select 
                          value={currentUser.whoCanFollow ?? 'all'}
                          onChange={(e) => {
                            onUpdateProfile({ whoCanFollow: e.target.value });
                            setShowStatusToast("Préférences de suivi sauvegardées !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs px-3 py-2 rounded-xl text-[#14100D] dark:text-[#ECE7F3] focus:outline-none focus:border-[#7C3AED]"
                        >
                          <option value="all">Tout le monde</option>
                          <option value="none">Personne (Bloquer les nouveaux abonnements)</option>
                        </select>
                      </div>

                      {/* Qui peut commenter */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#8A7A6A] uppercase tracking-widest block font-mono">Qui peut commenter mes histoires</label>
                        <select 
                          value={currentUser.whoCanComment ?? 'all'}
                          onChange={(e) => {
                            onUpdateProfile({ whoCanComment: e.target.value });
                            setShowStatusToast("Préférences de commentaires sauvegardées !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs px-3 py-2 rounded-xl text-[#14100D] dark:text-[#ECE7F3] focus:outline-none focus:border-[#7C3AED]"
                        >
                          <option value="all">Tout le monde, lecteurs connectés</option>
                          <option value="followers">Mes abonnés uniquement</option>
                          <option value="none">Personne (Désactiver l'espace commentaire)</option>
                        </select>
                      </div>

                      {/* Comptes Bloqués (liste réelle) */}
                      <div className="pt-2 space-y-1.5">
                        <label className="text-[11px] font-bold text-[#8A7A6A] uppercase tracking-widest block mb-1 font-mono">Comptes bloqués</label>
                        {renderBlockedList()}
                      </div>
                    </div>
                  </div>
  );
}

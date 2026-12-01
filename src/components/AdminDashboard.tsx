/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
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
    <div className="lg:max-w-none mx-auto px-4 sm:px-6 lg:px-10 xl:px-16 py-8 space-y-8 animate-fade-in text-left text-[#241A14] dark:text-[#F1E8DA]">
      
      {/* Intro banner */}
      <div>
        <h1 className="font-serif text-[28px] md:text-[38px] font-bold leading-[1.02] tracking-[-0.035em] flex items-center gap-3">
          <ShieldCheck className="w-8 h-8 shrink-0 -rotate-6 text-[#7C3AED] dark:text-[#B9A2F1]" />
          <span>Panneau de Modération Administrative</span>
        </h1>
        <p className="plume-hand -rotate-1 origin-left text-[20px] leading-tight text-[#6B5A48] dark:text-[#B8A992] mt-2 max-w-2xl">
          Supervisez la sécurité de PLUME, attribuez les certifications d'authenticité, et traitez les signalements communautaires.
        </p>
      </div>

      {/* Global Analytics Board */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        
        <button
          id="stat-card-members"
          type="button"
          onClick={() => goToSegment('users-management')}
          className="text-left bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5 transition hover:-translate-y-0.5 hover:shadow-[0_2px_12px_rgba(124,58,237,0.08)] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
        >
          <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] block">Membres Actifs</span>
          <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] mt-2">{allUsers.length}</p>
          <div className="text-[12px] text-[#7C3AED] dark:text-[#B9A2F1] mt-1.5 font-bold">Cliquez pour gérer les comptes →</div>
        </button>

        <div className="bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5">
          <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] block">Publications Globales</span>
          <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] mt-2">{stories.length}</p>
          <div className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] mt-1">{(() => { const n = stories.filter(s => s.status === 'Publié').length; return `${n} récit${n > 1 ? 's' : ''} publié${n > 1 ? 's' : ''}`; })()}</div>
        </div>

        <button
          id="stat-card-reports"
          type="button"
          onClick={() => goToSegment('moderation')}
          className="relative text-left bg-[#EBE4FB] border-[1.5px] border-[#ECE7F3] rounded-[20px] p-5 shadow-[0_2px_12px_rgba(124,58,237,0.08)] transition hover:-translate-y-0.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
        >
          <span className="text-[13px] font-bold text-[#241A14] block">Signalements Actifs</span>
          <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] text-[#241A14] mt-2">{flaggedStories.length + flaggedUsers.length}</p>
          <div className="text-[12px] text-[#241A14] mt-1.5 font-bold">Cliquez pour traiter les signalements →</div>
        </button>

        <div className="bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5">
          <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] block">Lectures Cumulées</span>
          <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] mt-2">{aggregateVols}</p>
          <div className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] mt-1">Vues de chapitres cumulées</div>
        </div>

      </div>

      {/* Navigation Tabs between Moderation and Users */}
      <div ref={segmentRef} className="flex flex-wrap gap-2 scroll-mt-4">
        <button
          id="admin-tab-moderation"
          onClick={() => setActiveSegment('moderation')}
          className={`flex min-h-[44px] items-center gap-1.5 px-5 py-2 rounded-full border-[1.5px] text-[14px] font-bold transition-all ${
            activeSegment === 'moderation'
              ? 'bg-[#7C3AED] text-[#FAF8FD] border-[#ECE7F3]'
              : 'bg-[#EFE6D6] text-[#241A14] border-transparent hover:border-[#ECE7F3] dark:bg-[#1E1814] dark:text-[#F1E8DA] dark:border-[#3A2F27]'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>Fiche des Signalements ({flaggedStories.length})</span>
        </button>

        <button
          id="admin-tab-users"
          onClick={() => setActiveSegment('users-management')}
          className={`flex min-h-[44px] items-center gap-1.5 px-5 py-2 rounded-full border-[1.5px] text-[14px] font-bold transition-all ${
            activeSegment === 'users-management'
              ? 'bg-[#7C3AED] text-[#FAF8FD] border-[#ECE7F3]'
              : 'bg-[#EFE6D6] text-[#241A14] border-transparent hover:border-[#ECE7F3] dark:bg-[#1E1814] dark:text-[#F1E8DA] dark:border-[#3A2F27]'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Certifications et Vérification des Auteurs</span>
        </button>
      </div>

      {/* Routing content views */}
      {activeSegment === 'moderation' ? (
        /* MODERATION CASE TABS */
        <div className="space-y-8 animate-fade-in">
          
          {/* SECTION : HISTOIRES SIGNALÉES */}
          <div className="space-y-4">
            <h3 className="font-serif text-[22px] font-bold tracking-[-0.02em] border-b-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] pb-2 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4" />
              <span>Histoires Signalées ({flaggedStories.length})</span>
            </h3>

            {flaggedStories.length === 0 ? (
              <div className="bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] rounded-[20px] py-8 text-center min-h-[140px] flex flex-col justify-center items-center">
                <CheckCircle className="w-8 h-8 -rotate-6 text-[#7C3AED] dark:text-[#B9A2F1] mb-2" />
                <h4 className="font-serif text-[18px] font-bold leading-tight">Aucun récit signalé</h4>
                <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] mt-1">Félicitations ! Tous les récits respectent pleinement la charte de PLUME.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {flaggedStories.map((story) => (
                  <div 
                    key={story.id} 
                    id={`flagged-story-admin-card-${story.id}`}
                    className="bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none"
                  >
                    
                    {/* Left part: details on why the story is flagged */}
                    <div className="space-y-2 flex-1 text-left">
                      <div className="flex items-center space-x-2">
                        <span className="inline-block rotate-[-3deg] text-[12px] font-extrabold text-[#241A14] bg-[#9B78EA] border-[1.5px] border-[#ECE7F3] px-2 py-0.5 rounded-md">
                          Récit Signalé
                        </span>
                        <span className="text-[12px] font-mono text-[#6B5A48] dark:text-[#B8A992]">ID: {story.id}</span>
                      </div>

                      <h4 className="font-serif text-[18px] font-bold tracking-[-0.02em]">{story.title}</h4>
                      <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] leading-normal line-clamp-2">
                        Synopsis: {story.description}
                      </p>

                      <div className="p-3 bg-[#FFF3C4] dark:bg-[#2E2610] border-[1.5px] border-dashed border-[#ECE7F3]/40 dark:border-[#EBE4FB]/40 rounded-[14px]">
                        <p className="text-[14px] text-[#241A14] dark:text-[#FFE89A] leading-relaxed">
                          <strong className="font-bold mr-1 block sm:inline">Motif du signalement :</strong>
                          {story.flagReason || 'Aucun motif de signalement spécifié.'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#6B5A48] dark:text-[#B8A992]">
                        <span>Auteur : <strong>{story.authorName}</strong></span>
                        <span>•</span>
                        <span>Genre : <strong>{story.genre}</strong></span>
                      </div>
                    </div>

                    {/* Actions buttons panel */}
                    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end flex-shrink-0">
                      <button
                        id={`dismiss-flag-btn-${story.id}`}
                        onClick={() => {
                          onDismissFlag(story.id);
                          showToast(`Le signalement de "${story.title}" a été annulé avec succès.`);
                        }}
                        className="min-h-[44px] px-4 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#FBF7EF] text-[#241A14] hover:bg-[#EBE4FB] text-[13px] font-bold transition flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Rétablir le récit</span>
                      </button>

                      <button
                        id={`delete-story-admin-btn-${story.id}`}
                        onClick={() => {
                          if (confirm(`Êtes-vous sûr de vouloir supprimer définitivement et de forcer la dépublication de "${story.title}" ?`)) {
                            onDeleteStory(story.id);
                          }
                        }}
                        className="min-h-[44px] px-4 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#241A14] text-[#FAF8FD] hover:bg-[#B3361A] text-[13px] font-bold transition flex items-center gap-1.5 cursor-pointer dark:border-[#9B78EA]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Supprimer le récit</span>
                      </button>
                    </div>

                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SECTION : COMPTES D'UTILISATEURS SIGNALÉS */}
          <div className="space-y-4 pt-4">
            <h3 className="font-serif text-[22px] font-bold tracking-[-0.02em] border-b-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] pb-2 flex items-center gap-2">
              <Users className="w-4 h-4" />
              <span>Comptes d'Utilisateurs Signalés ({flaggedUsers.length})</span>
            </h3>

            {flaggedUsers.length === 0 ? (
              <div className="bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] rounded-[20px] py-8 text-center min-h-[140px] flex flex-col justify-center items-center">
                <CheckCircle className="w-8 h-8 -rotate-6 text-[#7C3AED] dark:text-[#B9A2F1] mb-2" />
                <h4 className="font-serif text-[18px] font-bold leading-tight">Aucun compte signalé</h4>
                <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] mt-1">Tous les membres de PLUME se comportent de manière exemplaire.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {flaggedUsers.map((user) => (
                  <div 
                    key={user.id} 
                    id={`flagged-user-admin-card-${user.id}`}
                    className="bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none"
                  >
                    
                    {/* Left part: details on why the user is flagged */}
                    <div className="space-y-2 flex-1 text-left">
                      <div className="flex items-center space-x-2">
                        <span className="inline-block rotate-[-3deg] text-[12px] font-extrabold text-[#241A14] bg-[#9B78EA] border-[1.5px] border-[#ECE7F3] px-2 py-0.5 rounded-md">
                          Compte Signalé
                        </span>
                        <span className="text-[12px] font-mono text-[#6B5A48] dark:text-[#B8A992]">ID: {user.id}</span>
                      </div>

                      <div className="flex items-center space-x-3">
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
                          <span className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{user.email} • Rôle : {displayRole(user.role)}</span>
                        </div>
                      </div>

                      <div className="p-3 bg-[#FFF3C4] dark:bg-[#2E2610] border-[1.5px] border-dashed border-[#ECE7F3]/40 dark:border-[#EBE4FB]/40 rounded-[14px]">
                        <p className="text-[14px] text-[#241A14] dark:text-[#FFE89A] leading-relaxed">
                          <strong className="font-bold mr-1 block sm:inline">Motif du signalement :</strong>
                          {user.flagReason || 'Aucun motif de signalement spécifié.'}
                        </p>
                      </div>
                    </div>

                    {/* Actions buttons panel */}
                    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end flex-shrink-0">
                      <button
                        id={`dismiss-user-flag-btn-${user.id}`}
                        onClick={() => {
                          onDismissUserFlag(user.id);
                          showToast(`Le signalement du compte de @${user.username} a été absous avec succès.`);
                        }}
                        className="min-h-[44px] px-4 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#FBF7EF] text-[#241A14] hover:bg-[#EBE4FB] text-[13px] font-bold transition flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Rétablir le compte</span>
                      </button>

                      <button
                        id={`ban-user-admin-btn-${user.id}`}
                        onClick={() => {
                          if (confirm(`Voulez-vous suspendre définitivement l’utilisateur @${user.username} de PLUME ?`)) {
                            onBanUser(user.id);
                            showToast(`Le compte de @${user.username} a été banni avec succès.`);
                          }
                        }}
                        className="min-h-[44px] px-4 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#241A14] text-[#FAF8FD] hover:bg-[#B3361A] text-[13px] font-bold transition flex items-center gap-1.5 cursor-pointer dark:border-[#9B78EA]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Bannir le compte</span>
                      </button>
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
            Attribution des certifications d'Authenticité Plume
          </h3>

          <div className="bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] overflow-hidden divide-y divide-[#E3D8C6] dark:divide-[#3A2F27]">
            {allUsers.map((user) => {
              return (
                <div 
                  key={user.id} 
                  id={`admin-user-row-${user.id}`}
                  className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-left"
                >
                  
                  {/* Left details */}
                  <div className="flex items-center space-x-3">
                    <img
                      src={user.avatar}
                      alt={user.username}
                      className="w-11 h-11 rounded-full object-cover border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27]"
                      referrerPolicy="no-referrer"
                    />
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <span className="text-[15px] font-bold leading-tight">
                          {user.username}
                        </span>
                        {user.isVerified && <VerifiedBadge size="sm" />}
                        {user.isBanned && (
                          <span className="rotate-[-3deg] text-[11px] font-extrabold text-[#241A14] bg-[#9B78EA] border border-[#ECE7F3] px-1.5 py-0.5 rounded">
                            Suspendu
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{user.email} • Rôle : {displayRole(user.role)}</p>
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
                            : 'bg-[#FBF7EF] text-[#241A14] border-[#CDBFAE] hover:border-[#ECE7F3] dark:bg-[#14100D] dark:text-[#F1E8DA] dark:border-[#3A2F27]'
                        }`}
                        title="Mettre ce compte en avant"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{user.featured ? 'À la une ✓' : 'À la une'}</span>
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
                        <span>{user.isVerified ? 'Retirer certification' : 'Certifier (Auteur)'}</span>
                      </button>
                    ) : (
                      <span className="plume-hand min-w-0 text-[17px] text-[#6B5A48] dark:text-[#B8A992] px-2">Certification réservée aux auteurs</span>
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
                          <span>Réactiver</span>
                        </button>
                      ) : (
                        <button
                          id={`ban-user-btn-${user.id}`}
                          onClick={() => {
                            if (confirm(`Voulez-vous suspendre l’utilisateur @${user.username} de PLUME ? (Réversible)`)) {
                              onBanUser(user.id);
                            }
                          }}
                          className="shrink-0 whitespace-nowrap min-h-[40px] px-3.5 text-[13px] font-bold text-[#B3361A] dark:text-[#FF8A6E] bg-[#FBF7EF] dark:bg-[#14100D] border-[1.5px] border-[#B3361A] dark:border-[#FF8A6E] hover:bg-[#FFE1D8] rounded-full transition cursor-pointer"
                        >
                          Bannir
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

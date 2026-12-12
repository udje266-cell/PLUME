import { formatNumber } from '../../i18n/format';
import { useFeatures } from '../../utils/features';
import LegendName from '../LegendName';
import UserFrame from '../UserFrame';
import { UserMessageCard } from '../shop/MessageCardArt';
import React from 'react';
import { ArrowLeft, Info, MoreVertical, Phone, BookOpen } from 'lucide-react';
import { User, ReadingGroup } from '../../types';
import { VerifiedBadge } from '../VerifiedBadge';
import { useTranslation } from 'react-i18next';

export interface ThreadHeaderProps {
  closeThread: () => void;
  activeGroupId: string;
  setShowGroupSettings: React.Dispatch<React.SetStateAction<boolean>>;
  activeGroup: ReadingGroup;
  groupTyping: Record<string, string>;
  interlocutor: User;
  partnerIsGhost: boolean;
  onViewProfile: (userId: string) => void;
  onlineUserIds: Set<string>;
  setInfoPaneOpen: React.Dispatch<React.SetStateAction<boolean>>;
  infoPaneOpen: boolean;
  onStartGroupCall: (groupId: string, memberIds: string[]) => void;
  handleStartCall: () => void;
  setShowConversationMenu: React.Dispatch<React.SetStateAction<boolean>>;
}

export default function ThreadHeader({ closeThread, activeGroupId, setShowGroupSettings, activeGroup, groupTyping, interlocutor, partnerIsGhost, onViewProfile, onlineUserIds, setInfoPaneOpen, infoPaneOpen, onStartGroupCall, handleStartCall, setShowConversationMenu }: ThreadHeaderProps) {
  const features = useFeatures();
  const { t } = useTranslation('messages');
  return (
    <>
          {/* Thread Header (passe SOUS la barre d'etat en plein ecran mobile). */}
          <div className="px-4 py-3 bg-[#FAF8FD] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] flex items-center justify-between border-b-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] z-10 shrink-0 relative isolate" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
            {!activeGroupId && <UserMessageCard userId={interlocutor.id} />}
            <div className="flex items-center space-x-3 min-w-0">
              {/* Back mobile button */}
              <button 
                onClick={closeThread}
                className="h-11 w-11 -ms-2 flex items-center justify-center md:hidden hover:bg-[#F5F2FD] dark:hover:bg-white/10 rounded-full text-[#241A14] dark:text-[#F1E8DA] me-1"
                title={t('backToList')} aria-label={t('backToList')}
              >
                <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
              </button>

              {/* Header profile photo & title representation */}
              {activeGroupId ? (
                // Group Header Style (clic → réglages du groupe)
                <button type="button" onClick={() => setShowGroupSettings(true)} className="flex items-center gap-2 min-w-0 text-start">
                  <div className="w-10 h-10 rounded-full bg-[#EBE4FB] border border-[#ECE7F3] flex items-center justify-center text-[#241A14] font-bold shrink-0 overflow-hidden">
                    {activeGroup?.avatar
                      ? <img src={activeGroup.avatar} alt={activeGroup.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      : <BookOpen className="w-5 h-5" />}
                  </div>
                  <div className="text-start min-w-0">
                    <h4 className="text-base font-serif font-bold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] leading-none truncate max-w-[190px]">
                      {activeGroup?.name}
                    </h4>
                    <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] font-semibold mt-1 truncate max-w-[190px]">
                      {activeGroupId && groupTyping?.[activeGroupId] ? t('typing', { name: groupTyping[activeGroupId] }) : (activeGroup?.description || t('memberCount', { count: formatNumber(activeGroup?.members.length || 0) }))}
                    </p>
                  </div>
                </button>
              ) : (
                // Direct Solo Chat Header Style
                <>
                  <div className="relative shrink-0">
                    <UserFrame userId={interlocutor.id}>
                      <img
                        src={interlocutor.avatar}
                        alt={interlocutor.username}
                        onClick={() => { if (!partnerIsGhost) onViewProfile?.(interlocutor.id); }}
                        className="w-10 h-10 rounded-full object-cover border border-[#ECE7F3] dark:border-[#3A2F27] shrink-0 cursor-pointer hover:border-[#7C3AED]"
                        referrerPolicy="no-referrer"
                      />
                    </UserFrame>
                    {onlineUserIds.has(interlocutor.id) && (
                      <span className="absolute bottom-0 end-0 w-2.5 h-2.5 bg-emerald-600 border-2 border-[#FAF8FD] dark:border-[#14100D] rounded-full"></span>
                    )}
                  </div>

                  <div className="text-start min-w-0">
                    <h4
                      onClick={() => { if (!partnerIsGhost) onViewProfile?.(interlocutor.id); }}
                      className="text-lg font-serif font-bold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] leading-none flex items-center cursor-pointer hover:opacity-70 transition"
                    >
                      <LegendName userId={interlocutor.id} name={interlocutor.username} baseClassName="truncate max-w-[145px] sm:max-w-[200px]" />
                      {interlocutor.isVerified && <VerifiedBadge size="xs" className="ms-1" />}
                    </h4>
                    <p className="plume-mcard-text text-[11px] text-[#6B5A48] dark:text-[#B8A992] font-semibold mt-1">
                      {onlineUserIds.has(interlocutor.id) ? t('online') : t('offline')}
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Quick action tools - NO VIDEO: ONLY AUDIO per user's requests! */}
            <div className="plume-mcard-chip flex items-center space-x-1 text-[#8A7A68] shrink-0">
              {/* Volet infos — DESKTOP xl uniquement (masque en dessous). */}
              <button
                type="button"
                onClick={() => setInfoPaneOpen((v) => !v)}
                className={`hidden xl:inline-flex p-2 rounded-full transition ${infoPaneOpen ? 'bg-[#8656E6]/15 text-[#7C3AED] dark:text-[#B9A2F1]' : 'hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-[#7C3AED] dark:text-[#9B78EA]'}`}
                title={infoPaneOpen ? t('header.hideInfo') : (activeGroupId ? t('header.clubInfo') : t('header.contactInfo'))}
              >
                <Info className="w-4 h-4" />
              </button>
              {features.calls && <button
                type="button"
                className="p-2 hover:bg-[#F5F2FD] dark:hover:bg-white/5 rounded-full transition text-[#7C3AED] dark:text-[#9B78EA]"
                title={activeGroupId ? t('header.callClub') : t('header.call')}
                onClick={() => {
                  if (activeGroupId) onStartGroupCall?.(activeGroupId, activeGroup?.members || []);
                  else handleStartCall();
                }}
              >
                <Phone className="w-4 h-4 scale-105" />
              </button>}
              <button type="button" aria-label={t('header.options')} onClick={() => setShowConversationMenu(true)} className="p-2 rounded-full text-[#7C3AED] dark:text-[#9B78EA] hover:bg-[#F5F2FD] dark:hover:bg-white/5"><MoreVertical className="w-5 h-5" /></button>
            </div>
          </div>
    </>
  );
}

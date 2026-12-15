import UserFrame from '../UserFrame';
import { formatNumber } from '../../i18n/format';
import React from 'react';
import { X, BookOpen } from 'lucide-react';
import { User, ReadingGroup } from '../../types';
import { VerifiedBadge } from '../VerifiedBadge';
import { useTranslation } from 'react-i18next';

export interface InfoPaneProps {
  infoPaneOpen: boolean;
  activeGroupId: string;
  activeConversationId: string;
  setInfoPaneOpen: React.Dispatch<React.SetStateAction<boolean>>;
  activeGroup: ReadingGroup;
  setShowGroupSettings: React.Dispatch<React.SetStateAction<boolean>>;
  currentUser: User;
  allUsers: User[];
  onViewProfile: (userId: string) => void;
  onlineUserIds: Set<string>;
  interlocutor: User;
  partnerIsGhost: boolean;
}

export default function InfoPane({ infoPaneOpen, activeGroupId, activeConversationId, setInfoPaneOpen, activeGroup, setShowGroupSettings, currentUser, allUsers, onViewProfile, onlineUserIds, interlocutor, partnerIsGhost }: InfoPaneProps) {
  const { t } = useTranslation('messages');
  return (
    <>
        {/* THIRD COMPARTMENT: INFO PANE (profil du contact / membres du groupe).
            DESKTOP xl UNIQUEMENT — jamais rendu/visible sous xl (zero impact
            mobile & tablette). */}
        {infoPaneOpen && (activeGroupId || activeConversationId) && (
          <aside className="hidden xl:flex xl:col-span-3 flex-col bg-[#FAF8FD] dark:bg-[#14100D] border-s border-[#ECE7F3] dark:border-[#3A2F27] overflow-y-auto">
            <div className="px-4 py-3 border-b border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-between shrink-0">
              <span className="text-xs font-bold text-[#6B5A48] dark:text-[#8A7A68]">{t('info.title')}</span>
              <button onClick={() => setInfoPaneOpen(false)} className="p-1 text-[#8A7A68] hover:text-[#241A14] dark:hover:text-[#F1E8DA]" title={t('common:close')} aria-label={t('common:close')}><X className="w-4 h-4" /></button>
            </div>

            {activeGroupId ? (
              <div className="p-5 space-y-4 text-center">
                <div className="w-20 h-20 rounded-full bg-[#5626A8]/40 flex items-center justify-center text-[#9B78EA] mx-auto overflow-hidden">
                  {activeGroup?.avatar
                    ? <img src={activeGroup.avatar} alt={activeGroup.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    : <BookOpen className="w-8 h-8" />}
                </div>
                <div>
                  <h3 className="font-serif font-bold text-sm text-[#241A14] dark:text-[#F1E8DA]">{activeGroup?.name}</h3>
                  {activeGroup?.description && <p className="text-[11px] text-[#8A7A68] mt-1 leading-snug">{activeGroup.description}</p>}
                </div>
                <button
                  onClick={() => setShowGroupSettings(true)}
                  className="w-full min-h-[44px] rounded-full bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] hover:bg-[#F5F2FD] text-[#241A14] dark:text-[#F1E8DA] text-xs font-bold transition"
                >
                  {t('info.clubSettings')}
                </button>
                <div className="text-start pt-2 border-t border-[#ECE7F3] dark:border-[#3A2F27]">
                  <h4 className="text-[10px] font-bold text-[#8A7A68] mb-2">{t('info.members', { count: formatNumber(activeGroup?.members.length || 0) })}</h4>
                  <div className="space-y-1.5">
                    {(activeGroup?.members || []).map((mid) => {
                      // Annuaire, sinon fiche membre du groupe (roster) : un membre
                      // absent de l'annuaire local ne disparait plus de la liste.
                      const r = activeGroup?.roster?.find((x) => x.userId === mid);
                      const m = mid === currentUser.id
                        ? currentUser
                        : (allUsers.find((u) => u.id === mid)
                          || (r ? ({ id: mid, username: r.username || t('member'), avatar: r.avatar, isVerified: !!r.isVerified } as User) : null));
                      if (!m) return null;
                      return (
                        <button key={mid} onClick={() => onViewProfile?.(m.id)} className="w-full flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-start transition">
                          <UserFrame userId={m.id}><img src={m.avatar} alt={m.username} className="w-8 h-8 rounded-full object-cover shrink-0" referrerPolicy="no-referrer" /></UserFrame>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1 text-[11px] font-bold text-[#241A14] dark:text-[#F1E8DA] truncate">
                              {m.username}{m.isVerified && <VerifiedBadge size="xs" />}
                            </span>
                            {activeGroup?.creatorId === m.id && <span className="text-[9px] text-[#8656E6] font-bold">{t('info.creator')}</span>}
                          </span>
                          {onlineUserIds.has(m.id) && <span className="w-2 h-2 rounded-full bg-green-500 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-5 space-y-4 text-center">
                <div className="relative w-24 h-24 mx-auto">
                  <UserFrame userId={interlocutor.id}><img src={interlocutor.avatar} alt={interlocutor.username} className="w-24 h-24 rounded-full object-cover ring-4 ring-[#8656E6]/10" referrerPolicy="no-referrer" /></UserFrame>
                  {onlineUserIds.has(interlocutor.id) && <span className="absolute bottom-1 end-1 w-4 h-4 bg-green-500 border-2 border-[#FAF8FD] dark:border-[#14100D] rounded-full" />}
                </div>
                <div>
                  <h3 className="font-serif font-bold text-base text-[#241A14] dark:text-[#F1E8DA] flex items-center justify-center gap-1">
                    {interlocutor.username}{interlocutor.isVerified && <VerifiedBadge size="sm" />}
                  </h3>
                  <p className="text-[11px] text-[#8A7A68] mt-0.5">{onlineUserIds.has(interlocutor.id) ? t('online') : t('offline')}</p>
                </div>
                {interlocutor.bio && <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] leading-relaxed italic">« {interlocutor.bio} »</p>}
                <button
                  onClick={() => { if (!partnerIsGhost) onViewProfile?.(interlocutor.id); }}
                  className="w-full min-h-[44px] rounded-full bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] hover:bg-[#F5F2FD] text-[#241A14] dark:text-[#F1E8DA] text-xs font-bold transition"
                >
                  {t('info.viewProfile')}
                </button>
              </div>
            )}
          </aside>
        )}
    </>
  );
}

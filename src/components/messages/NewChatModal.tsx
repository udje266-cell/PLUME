import UserFrame from '../UserFrame';
import { formatNumber } from '../../i18n/format';
import React from 'react';
import { createPortal } from 'react-dom';
import { Search, PlusCircle, X } from 'lucide-react';
import { User } from '../../types';
import { useTranslation } from 'react-i18next';

export interface NewChatModalProps {
  isNewChatOpen: boolean;
  setIsNewChatOpen: React.Dispatch<React.SetStateAction<boolean>>;
  authorSearch: string;
  setAuthorSearch: React.Dispatch<React.SetStateAction<string>>;
  currentUser: User;
  friendIds: string[];
  allUsers: User[];
  selectDirectAuthor: (authorId: string) => Promise<void>;
}

export default function NewChatModal({ isNewChatOpen, setIsNewChatOpen, authorSearch, setAuthorSearch, currentUser, friendIds, allUsers, selectDirectAuthor }: NewChatModalProps) {
  const { t } = useTranslation('messages');
  return (
    <>
      {/* POPUP MODAL: WRITE A NEW DIRECT MESSAGE */}
      {isNewChatOpen && createPortal(
        <div
          className="fixed inset-0 bg-[#241A14]/55 dark:bg-black/70 z-[2147483000] flex items-center justify-center p-4"
          onClick={() => setIsNewChatOpen(false)}
        >
          <div
            role="dialog" aria-modal="true" aria-label={t('newChat.title')} onKeyDown={event => { if (event.key === 'Escape') setIsNewChatOpen(false); }}
            className="bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-[22px] w-full max-w-md max-h-[85vh] overflow-hidden flex flex-col shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none animate-fade-in text-start"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-between">
              <h3 className="text-sm font-serif font-bold text-[#241A14] dark:text-[#F1E8DA] flex items-center space-x-1.5">
                <PlusCircle className="w-5 h-5 text-[#7C3AED]" />
                <span>{t('newChat.title')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsNewChatOpen(false)}
                aria-label={t('newChat.close')}
                className="p-1 hover:bg-[#EBE4FB] dark:hover:bg-white/5 rounded-full text-[#8A7A68] dark:text-[#B8A992] transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-[#ECE7F3] dark:border-[#3A2F27]">
              <div className="relative bg-[#F5F2FD] dark:bg-[#14100D] rounded-xl flex items-center px-3 py-2">
                <Search className="w-4 h-4 text-[#8A7A68] shrink-0 me-2" />
                <input
                  type="text"
                  autoFocus aria-label={t('newChat.searchLabel')} placeholder={t('newChat.search')}
                  value={authorSearch}
                  onChange={(e) => setAuthorSearch(e.target.value)}
                  className="w-full bg-transparent text-xs text-[#241A14] dark:text-[#F1E8DA] placeholder-[#8A7A68] border-none outline-none focus:ring-0 p-0"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {(() => {
              // On ne propose que les AMIS pour démarrer une discussion — sauf un
              // administrateur, qui peut écrire à n'importe qui.
              // « Ami » = MÊME définition que le profil : abonnement MUTUEL ∪
              // relations d'amitié acceptées (sinon « Mes amis » affichait 0 alors
              // que l'utilisateur a des amis par abonnement mutuel).
              const isAdmin = currentUser.role === 'Administrateur';
              const followers = currentUser.followers || [];
              const following = currentUser.following || [];
              const mutualFollow = following.filter((id) => followers.includes(id));
              const friendSet = new Set<string>([...mutualFollow, ...(friendIds || [])]);
              const eligible = allUsers
                .filter(u => u.id !== currentUser.id)
                .filter(u => isAdmin || friendSet.has(u.id));
              const shown = eligible.filter(u => u.username.toLowerCase().includes(authorSearch.toLowerCase()));
              return (
              <>
              <p className="text-[10px] font-mono font-bold text-[#8A7A68] mb-2">{isAdmin ? t('newChat.users', { count: formatNumber(eligible.length) }) : t('newChat.friends', { count: formatNumber(eligible.length) })}</p>
              {eligible.length === 0 ? (
                <p className="text-[11px] text-[#8A7A68] text-center py-8 px-4 leading-relaxed">{t('newChat.noFriends')}</p>
              ) : shown.length === 0 ? (
                <p className="text-[11px] text-[#8A7A68] text-center py-8">{t('newChat.noResults')}</p>
              ) : shown
                .map((userObj) => (
                  <button
                    key={userObj.id}
                    onClick={() => selectDirectAuthor(userObj.id)}
                    className="w-full flex items-center space-x-3.5 p-3 rounded-2xl hover:bg-[#8656E6]/5 dark:hover:bg-[#5626A8]/15 border border-[#ECE7F3] hover:border-[#7C3AED]/20 text-start transition"
                  >
                    <UserFrame userId={userObj.id}>
                      <img
                      src={userObj.avatar}
                      alt={userObj.username}
                      className="w-10 h-10 rounded-full object-cover shrink-0 ring-2 ring-[#7C3AED]/5"
                    />
                    </UserFrame>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#241A14] dark:text-[#F1E8DA]">{userObj.username}</span>
                      </div>
                      <p className="text-[10px] text-[#8A7A68] truncate mt-0.5">{userObj.bio || t('newChat.noBio')}</p>
                    </div>
                  </button>
                ))
              }
              </>
              );
              })()}
            </div>
          </div>
        </div>, document.body
      )}
    </>
  );
}

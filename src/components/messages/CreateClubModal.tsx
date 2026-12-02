import React from 'react';
import { createPortal } from 'react-dom';
import { Users, X, Check } from 'lucide-react';
import { User, Story } from '../../types';
import { useTranslation } from 'react-i18next';

export interface CreateClubModalProps {
  isNewGroupOpen: boolean;
  setIsNewGroupOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleCreateGroupSubmit: (e: React.FormEvent) => Promise<void>;
  newGroupName: string;
  setNewGroupName: React.Dispatch<React.SetStateAction<string>>;
  newGroupDesc: string;
  setNewGroupDesc: React.Dispatch<React.SetStateAction<string>>;
  newGroupStoryId: string;
  setNewGroupStoryId: React.Dispatch<React.SetStateAction<string>>;
  stories: Story[];
  currentUser: User;
  friendIds: string[];
  allUsers: User[];
  groupSelectedMembers: string[];
  toggleSelectGroupMember: (uid: string) => void;
  creatingGroup: boolean;
}

export default function CreateClubModal({ isNewGroupOpen, setIsNewGroupOpen, handleCreateGroupSubmit, newGroupName, setNewGroupName, newGroupDesc, setNewGroupDesc, newGroupStoryId, setNewGroupStoryId, stories, currentUser, friendIds, allUsers, groupSelectedMembers, toggleSelectGroupMember, creatingGroup }: CreateClubModalProps) {
  const { t } = useTranslation('messages');
  return (
    <>
      {/* POPUP MODAL: CREATE A READING GROUP */}
      {isNewGroupOpen && createPortal(
        <div
          className="fixed inset-0 bg-[#241A14]/55 dark:bg-black/70 z-[2147483000] flex items-center justify-center p-4"
          onClick={() => setIsNewGroupOpen(false)}
        >
          <div
            role="dialog" aria-modal="true" aria-label={t('newGroup.title')} onKeyDown={event => { if (event.key === 'Escape') setIsNewGroupOpen(false); }}
            className="bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-[22px] w-full max-w-md max-h-[85vh] overflow-hidden flex flex-col shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none animate-fade-in text-start"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-between">
              <h3 className="text-sm font-serif font-bold text-[#241A14] dark:text-[#F1E8DA] flex items-center space-x-1.5 select-none">
                <Users className="w-5 h-5 text-[#7C3AED]" />
                <span>{t('newGroup.title')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsNewGroupOpen(false)}
                aria-label={t('newGroup.close')}
                className="p-1 hover:bg-[#EBE4FB] dark:hover:bg-white/5 rounded-full text-[#8A7A68] dark:text-[#B8A992] transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateGroupSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="font-serif text-sm font-bold tracking-[-0.02em] text-[#6B5A48] dark:text-[#B8A992]">{t('newGroup.name')}</label>
                <input
                  type="text"
                  required
                  autoFocus aria-label={t('newGroup.name')} placeholder={t('newGroup.namePlaceholder')}
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  className="w-full bg-[#F5F2FD] dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs text-[#241A14] dark:text-[#F1E8DA] rounded-xl px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-[#7C3AED]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-serif text-sm font-bold tracking-[-0.02em] text-[#6B5A48] dark:text-[#B8A992]">{t('newGroup.description')}</label>
                <input
                  type="text"
                  placeholder={t('newGroup.descriptionPlaceholder')}
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  className="w-full bg-[#F5F2FD] dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs text-[#241A14] dark:text-[#F1E8DA] rounded-xl px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-[#7C3AED]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-serif text-sm font-bold tracking-[-0.02em] text-[#6B5A48] dark:text-[#B8A992]">{t('newGroup.story')}</label>
                <select
                  value={newGroupStoryId}
                  onChange={(e) => setNewGroupStoryId(e.target.value)}
                  className="w-full bg-[#F5F2FD] dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs text-[#241A14] dark:text-[#F1E8DA] rounded-xl px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-[#7C3AED]"
                >
                  <option value="">{t('newGroup.noStory')}</option>
                  {stories.filter((story, index, all) => story.status === 'Publié' && all.findIndex(other => other.id === story.id) === index).map((story) => (
                    <option key={story.id} value={story.id}>
                      {story.title} ({t('club.by', { author: story.authorName })})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 flex-1 flex flex-col">
                <label className="font-serif text-sm font-bold tracking-[-0.02em] text-[#6B5A48] dark:text-[#B8A992]">{t('newGroup.founders')}</label>
                {(() => {
                  // On ne peut inviter que ses AMIS (comme pour démarrer une
                  // discussion) — sauf un administrateur, qui peut inviter tout
                  // le monde. « Ami » = abonnement MUTUEL ∪ amitiés acceptées.
                  const isAdminGrp = currentUser.role === 'Administrateur';
                  const grpFollowers = currentUser.followers || [];
                  const grpFollowing = currentUser.following || [];
                  const grpMutual = grpFollowing.filter((id) => grpFollowers.includes(id));
                  const grpFriendSet = new Set<string>([...grpMutual, ...(friendIds || [])]);
                  const grpEligible = allUsers
                    .filter(u => u.id !== currentUser.id)
                    .filter(u => isAdminGrp || grpFriendSet.has(u.id));
                  return (
                <div className="bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl p-3 max-h-[170px] overflow-y-auto space-y-1.5">
                  {grpEligible.length === 0 ? (
                    <p className="text-[11px] text-[#8A7A68] text-center py-6 px-3 leading-relaxed">{t('newGroup.noFriends')}</p>
                  ) : grpEligible
                    .map((memberUser) => {
                      const isSelected = groupSelectedMembers.includes(memberUser.id);
                      return (
                        <div 
                          key={memberUser.id}
                          onClick={() => toggleSelectGroupMember(memberUser.id)}
                          className="flex items-center justify-between p-2 rounded-lg hover:bg-[#EBE4FB] dark:hover:bg-white/5 cursor-pointer text-xs"
                        >
                          <div className="flex items-center space-x-2">
                            <img
                              src={memberUser.avatar}
                              alt={memberUser.username}
                              className="w-6 h-6 rounded-full object-cover"
                            />
                            <span className="font-bold text-[#241A14] dark:text-[#F1E8DA]">{memberUser.username}</span>
                          </div>
                          <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                            isSelected 
                              ? 'bg-[#7C3AED] border-[#7C3AED] text-white' 
                              : 'border-[#D7C9F7] dark:border-[#3A2F27]'
                          }`}>
                            {isSelected && <Check className="w-3 h-3 text-white fill-current shrink-0" />}
                          </div>
                        </div>
                      );
                    })
                  }
                </div>
                  );
                })()}
              </div>

              <button
                type="submit"
                disabled={!newGroupName.trim() || creatingGroup}
                className="w-full bg-[#7C3AED] hover:bg-[#6A2FCF] disabled:opacity-40 text-white font-bold text-xs py-3 rounded-xl transition duration-150 shadow-[0_2px_10px_rgba(124,58,237,0.10)] shadow-[#8656E6]/10"
              >
                {creatingGroup ? t('newGroup.creating') : t('newGroup.create')}
              </button>
            </form>
          </div>
        </div>, document.body
      )}
    </>
  );
}

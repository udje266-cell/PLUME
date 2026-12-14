import { CHAT_REACTIONS } from '../../utils/chatContent';
import { confirmDelete } from '../ui/ConfirmHost';
import React from 'react';
import { createPortal } from 'react-dom';
import { Send, Trash2, Check, Flag } from 'lucide-react';
import { openReport } from '../moderation/MemberModeration';
import { Message, User, ReadingGroup } from '../../types';
import { useTranslation } from 'react-i18next';

export interface MessageActionsSheetProps {
  actionMsg: Message;
  setActionMsg: React.Dispatch<React.SetStateAction<Message>>;
  activeGroupId: string;
  activeGroup: ReadingGroup;
  GROUP_EMOJIS: string[];
  reactionBusy: boolean;
  reactGroupMsg: (id: string, emoji: string) => void;
  reactDirectMessage: (message: Message, emoji: string) => Promise<void>;
  startReply: (m: Message) => void;
  canEdit: (m: Message) => boolean;
  startEdit: (m: Message) => void;
  deleteForMe: (id: string) => void;
  canDeleteForEveryone: (m: Message) => boolean;
  onDeleteGroupMessageForEveryone: (messageId: string) => void;
  onDeleteMessageForEveryone: (messageId: string) => void;
  isGroupModPlus: boolean;
  pinGroupMsg: (m: any) => void;
  currentUser: User;
  adminDeleteGroupMsg: (id: string) => void;
}

export default function MessageActionsSheet({ actionMsg, setActionMsg, activeGroupId, activeGroup, GROUP_EMOJIS, reactionBusy, reactGroupMsg, reactDirectMessage, startReply, canEdit, startEdit, deleteForMe, canDeleteForEveryone, onDeleteGroupMessageForEveryone, onDeleteMessageForEveryone, isGroupModPlus, pinGroupMsg, currentUser, adminDeleteGroupMsg }: MessageActionsSheetProps) {
  const { t } = useTranslation('messages');
  return (
    <>
      {/* MENU D'ACTIONS SUR UN MESSAGE (appui long) — répondre / modifier / supprimer. */}
      {actionMsg && createPortal(
        <div className="fixed inset-0 z-[2147483000] bg-black/50 flex items-end justify-center" onClick={() => setActionMsg(null)}>
          <div className="w-full max-w-md bg-[#FAF8FD] dark:bg-[#1E1814] rounded-t-[22px] border-[1.5px] border-b-0 border-[#ECE7F3] dark:border-[#3A2F27] p-2 animate-fade-in" onClick={(e) => e.stopPropagation()} style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}>
            {/* Reactions rapides (groupe) */}
            {(!activeGroupId || activeGroup?.allowReactions !== false) && !actionMsg.deletedForEveryone && (
              <div className="flex items-center justify-around px-3 py-2 mb-1 border-b border-[#ECE7F3] dark:border-[#3A2F27]">
                {(activeGroupId ? GROUP_EMOJIS : CHAT_REACTIONS).map((e) => (
                  <button key={e} disabled={reactionBusy} onClick={() => activeGroupId ? reactGroupMsg(actionMsg.id, e) : void reactDirectMessage(actionMsg, e)} className="text-2xl hover:scale-125 active:scale-95 transition" aria-label={t('reactions.react', { emoji: e })}>{e}</button>
                ))}
              </div>
            )}
            <button onClick={() => startReply(actionMsg)} className="w-full flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-2xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-start">
              <Send className="w-4 h-4 text-[#7C3AED] -scale-x-100" /><span className="text-sm font-bold">{t('actions.reply')}</span>
            </button>
            {canEdit(actionMsg) && (
              <button onClick={() => startEdit(actionMsg)} className="w-full flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-2xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-start">
                <Check className="w-4 h-4 text-[#7C3AED]" /><span className="text-sm font-bold">{t('actions.edit')}</span>
              </button>
            )}
            {actionMsg.senderId !== currentUser.id && !actionMsg.deletedForEveryone && !String(actionMsg.id).includes('temp') && (
              <button onClick={() => { openReport(activeGroupId ? 'GROUP_MESSAGE' : 'MESSAGE', actionMsg.id); setActionMsg(null); }} className="w-full flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-2xl hover:bg-red-500/10 text-start">
                <Flag className="w-4 h-4 text-[#B42318]" /><span className="text-sm font-bold text-[#B42318]">{t('actions.report')}</span>
              </button>
            )}
            <button onClick={async () => { const id = actionMsg.id; if (await confirmDelete(t('common:confirmDelete.message'))) deleteForMe(id); }} className="w-full flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-2xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-start">
              <Trash2 className="w-4 h-4 text-[#6B5A48]" /><span className="text-sm font-bold">{t('actions.deleteForMe')}</span>
            </button>
            {canDeleteForEveryone(actionMsg) && (
              <button onClick={async () => { const id = actionMsg.id; if (!(await confirmDelete(t('common:confirmDelete.messageForAll')))) return; if (activeGroupId) onDeleteGroupMessageForEveryone?.(id); else onDeleteMessageForEveryone?.(id); setActionMsg(null); }} className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl hover:bg-red-500/10 text-start">
                <Trash2 className="w-4 h-4 text-red-500" /><span className="text-sm font-bold text-red-500">{t('actions.deleteForEveryone')}</span>
              </button>
            )}
            {/* Moderation de groupe (moderateur / admin / proprietaire) */}
            {activeGroupId && isGroupModPlus && !actionMsg.deletedForEveryone && (
              <button onClick={() => pinGroupMsg(actionMsg)} className="w-full flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-2xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-start">
                <span className="w-4 text-center text-sm">📌</span><span className="text-sm font-bold">{(actionMsg as Message & { pinned?: boolean }).pinned ? t('actions.unpin') : t('actions.pin')}</span>
              </button>
            )}
            {activeGroupId && isGroupModPlus && !actionMsg.deletedForEveryone && actionMsg.senderId !== currentUser.id && (
              <button onClick={async () => { const id = actionMsg.id; if (await confirmDelete(t('actions.modDeleteConfirm'))) adminDeleteGroupMsg(id); }} className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl hover:bg-red-500/10 text-start">
                <Trash2 className="w-4 h-4 text-red-500" /><span className="text-sm font-bold text-red-500">{t('actions.modDelete')}</span>
              </button>
            )}
            <button onClick={() => setActionMsg(null)} className="w-full px-4 py-3 mt-1 text-center text-sm font-bold text-[#8A7A68]">{t('common:cancel')}</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

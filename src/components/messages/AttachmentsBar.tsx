import { type ChatShare } from '../../utils/chatContent';
import { formatNumber } from '../../i18n/format';
import React from 'react';
import { X, BookOpen, Sticker, EyeOff, BarChart3, Image as ImageIcon, FileText } from 'lucide-react';
import { ReadingGroup, Story } from '../../types';
import { useTranslation } from 'react-i18next';

export interface AttachmentsBarProps {
  threadError: string;
  photoFileRef: React.RefObject<HTMLInputElement>;
  uploadAttachment: (file: File | null, kind: "photo" | "file") => Promise<void>;
  documentFileRef: React.RefObject<HTMLInputElement>;
  attachmentProgress: number;
  pendingShare: ChatShare;
  stories: Story[];
  sendingMessage: boolean;
  setPendingShare: React.Dispatch<React.SetStateAction<ChatShare>>;
  showAttachments: boolean;
  composerLocked: boolean;
  activeGroupId: string;
  activeGroup: ReadingGroup;
  setShowBookPicker: React.Dispatch<React.SetStateAction<boolean>>;
  setBookSearch: React.Dispatch<React.SetStateAction<string>>;
  setShowAttachments: React.Dispatch<React.SetStateAction<boolean>>;
  spoilerMode: boolean;
  setSpoilerMode: React.Dispatch<React.SetStateAction<boolean>>;
  setShowStickers: React.Dispatch<React.SetStateAction<boolean>>;
  setPollDraft: React.Dispatch<React.SetStateAction<{ q: string; options: string[]; }>>;
}

export default function AttachmentsBar({ threadError, photoFileRef, uploadAttachment, documentFileRef, attachmentProgress, pendingShare, stories, sendingMessage, setPendingShare, showAttachments, composerLocked, activeGroupId, activeGroup, setShowBookPicker, setBookSearch, setShowAttachments, spoilerMode, setSpoilerMode, setShowStickers, setPollDraft }: AttachmentsBarProps) {
  const { t } = useTranslation('messages');
  return (
    <>
              {threadError && <p role="alert" className="text-xs px-2 text-rose-500 dark:text-rose-300">{threadError}</p>}
              <input ref={photoFileRef} aria-label={t('attach.choosePhoto')} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif" className="hidden" onChange={event => { void uploadAttachment(event.target.files?.[0] || null, 'photo'); event.target.value = ''; }} />
              <input ref={documentFileRef} aria-label={t('attach.chooseFile')} type="file" accept=".pdf,.epub,.txt,.docx,.odt,.rtf,.md,.csv" className="hidden" onChange={event => { void uploadAttachment(event.target.files?.[0] || null, 'file'); event.target.value = ''; }} />
              {attachmentProgress !== null && <p role="status" className="text-xs text-[#7C3AED] dark:text-[#B9A2F1]">{t('attach.progress', { percent: formatNumber(attachmentProgress / 100, { style: 'percent' }) })}</p>}
              {pendingShare && <div className="flex items-center gap-2 p-2 rounded-xl bg-[#8656E6]/10 text-xs"><BookOpen className="w-4 h-4 shrink-0 text-[#8656E6]" /><span className="flex-1 min-w-0 truncate">{pendingShare.kind === 'book' ? stories.find(book => book.id === pendingShare.storyId)?.title || t('attach.bookToShare') : pendingShare.name} · {t('attach.ready')}</span><button type="button" aria-label={t('attach.remove')} disabled={sendingMessage} onClick={() => setPendingShare(null)}><X className="w-4 h-4" /></button></div>}
              {showAttachments && !composerLocked && <div role="group" aria-label={t('attach.menu')} className="grid grid-cols-3 gap-2 rounded-2xl border border-[#ECE7F3] bg-[#FAF8FD] dark:border-[#3A2F27] dark:bg-[#1E1814] p-2">
                {(!activeGroupId || activeGroup?.allowMedia !== false) && <><button type="button" onClick={() => photoFileRef.current?.click()} className="p-2 flex flex-col items-center gap-1.5 text-xs text-[#7C3AED] dark:text-[#B9A2F1]"><ImageIcon className="w-5 h-5" />{t('attach.photos')}</button><button type="button" onClick={() => { setShowBookPicker(true); setBookSearch(''); setShowAttachments(false); }} className="p-2 flex flex-col items-center gap-1.5 text-xs text-[#7C3AED] dark:text-[#B9A2F1]"><BookOpen className="w-5 h-5" />{t('attach.books')}</button><button type="button" onClick={() => documentFileRef.current?.click()} className="p-2 flex flex-col items-center gap-1.5 text-xs text-[#7C3AED] dark:text-[#B9A2F1]"><FileText className="w-5 h-5" />{t('attach.files')}</button></>}
                <button type="button" aria-pressed={spoilerMode} onClick={() => { setSpoilerMode(value => !value); setShowAttachments(false); }} className="p-2 flex flex-col items-center gap-1.5 text-xs text-[#7C3AED] dark:text-[#B9A2F1]"><EyeOff className="w-5 h-5" />{t('spoiler.title')}</button>
                <button type="button" onClick={() => { setShowStickers(true); setShowAttachments(false); }} className="p-2 flex flex-col items-center gap-1.5 text-xs text-[#7C3AED] dark:text-[#B9A2F1]"><Sticker className="w-5 h-5" />{t('sticker.title')}</button>
                {activeGroupId && <button type="button" onClick={() => { setPollDraft({ q: '', options: ['', ''] }); setShowAttachments(false); }} className="p-2 flex flex-col items-center gap-1.5 text-xs text-[#7C3AED] dark:text-[#B9A2F1]"><BarChart3 className="w-5 h-5" />{t('poll.badge')}</button>}
              </div>}
    </>
  );
}

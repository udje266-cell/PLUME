import { messagePreview } from '../../utils/inbox';
import React from 'react';
import { X, Megaphone, EyeOff } from 'lucide-react';
import { Message } from '../../types';
import { useTranslation } from 'react-i18next';

export interface ComposerContextBarsProps {
  replyTo: Message;
  editingMsg: Message;
  setMessageText: React.Dispatch<React.SetStateAction<string>>;
  setReplyTo: React.Dispatch<React.SetStateAction<Message>>;
  setEditingMsg: React.Dispatch<React.SetStateAction<Message>>;
  activeGroupId: string;
  isGroupAdminPlus: boolean;
  setAnnounceNext: React.Dispatch<React.SetStateAction<boolean>>;
  announceNext: boolean;
  spoilerMode: boolean;
  setSpoilerMode: React.Dispatch<React.SetStateAction<boolean>>;
}

export default function ComposerContextBars({ replyTo, editingMsg, setMessageText, setReplyTo, setEditingMsg, activeGroupId, isGroupAdminPlus, setAnnounceNext, announceNext, spoilerMode, setSpoilerMode }: ComposerContextBarsProps) {
  const { t } = useTranslation('messages');
  return (
    <>
              {/* Barre « réponse à » / « modification » au-dessus du champ. */}
              {(replyTo || editingMsg) && (
                <div className="flex items-center gap-2 mb-1.5 px-3 py-2 rounded-xl bg-[#8656E6]/10 border-s-2 border-[#8656E6]">
                  <div className="min-w-0 flex-1">
                    <p className="text-[9px] font-bold text-[#7C3AED] dark:text-[#9B78EA]">{editingMsg ? t('composer.editing') : t('composer.replyingTo')}</p>
                    <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] truncate">
                      {messagePreview((editingMsg || replyTo)!)}
                    </p>
                  </div>
                  <button type="button" onClick={() => { if (editingMsg) setMessageText(''); setReplyTo(null); setEditingMsg(null); }} className="text-[#8A7A68] hover:text-[#6B5A48] shrink-0" aria-label={t('common:cancel')}><X className="w-4 h-4" /></button>
                </div>
              )}

              {/* Sélecteur d'émojis (rendus avec la police native du téléphone) */}
              {/* Bandeau « mode annonce » : bascule pour les admins. */}
              {activeGroupId && isGroupAdminPlus && (
                <button
                  type="button"
                  onClick={() => setAnnounceNext((v) => !v)}
                  className={`mb-1.5 flex items-center gap-2 px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${announceNext ? 'bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3]' : 'bg-[#F5F2FD] dark:bg-[#1E1814] text-[#6B5A48] dark:text-[#B8A992]'}`}
                  title={t('composer.announceTitle')}
                >
                  <Megaphone className="w-3.5 h-3.5 shrink-0" />
                  {announceNext ? t('composer.announceOn') : t('composer.announceOff')}
                </button>
              )}

              {spoilerMode && <p className="text-xs text-[#6B5A48] dark:text-[#B8A992] rounded-full bg-[#F5F2FD] dark:bg-[#1E1814] px-3 py-1 flex items-center gap-2"><EyeOff className="w-4 h-4" />{t('composer.spoilerOn')}<button type="button" aria-label={t('composer.spoilerOff')} onClick={() => setSpoilerMode(false)}><X className="w-3.5 h-3.5" /></button></p>}

    </>
  );
}

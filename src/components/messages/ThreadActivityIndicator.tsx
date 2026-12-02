import { Mic, Feather } from 'lucide-react';
import { User } from '../../types';
import { useTranslation } from 'react-i18next';

export interface ThreadActivityIndicatorProps {
  partnerRecording: boolean;
  groupRecordingName: string;
  activeGroupId: string;
  interlocutor: User;
  partnerTyping: boolean;
  groupTyping: Record<string, string>;
}

export default function ThreadActivityIndicator({ partnerRecording, groupRecordingName, activeGroupId, interlocutor, partnerTyping, groupTyping }: ThreadActivityIndicatorProps) {
  const { t } = useTranslation('messages');
  return (
    <>
              {/* Indicateur « enregistre un audio… » (prioritaire) — privé ET groupe */}
              {(partnerRecording || groupRecordingName) && (
                <div className="flex justify-start animate-fade-in mt-1">
                  <div className="bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] rounded-ss-md px-3 py-2 flex items-center gap-1.5 shadow-sm">
                    <Mic className="w-4 h-4 text-red-500 animate-pulse" />
                    <span className="text-[10px] text-[#241A14] dark:text-[#B8A992] italic">
                      {t('voice.partnerRecording', { name: activeGroupId ? groupRecordingName : interlocutor.username })}
                    </span>
                  </div>
                </div>
              )}
              {/* Indicateur « en train d'écrire » (plume qui écrit) — privé ET groupe */}
              {!partnerRecording && !groupRecordingName && (partnerTyping || (activeGroupId && groupTyping?.[activeGroupId])) && (
                <div className="flex justify-start animate-fade-in mt-1">
                  <div className="bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] rounded-ss-md px-3 py-2 flex items-center gap-1.5 shadow-sm">
                    <Feather className="w-4 h-4 text-[#8656E6] dark:text-[#B9A2F1] animate-feather-write" />
                    <span className="text-[10px] text-[#241A14] dark:text-[#B8A992] italic">
                      {t('typing', { name: activeGroupId ? groupTyping?.[activeGroupId] : interlocutor.username })}
                    </span>
                  </div>
                </div>
              )}
    </>
  );
}

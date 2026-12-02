import { useTranslation, Trans } from 'react-i18next';
import { formatNumber } from '../../i18n/format';
import { User, Conversation } from '../../types';

export interface MessageRequestBannerProps {
  requestPendingForMe: boolean;
  interlocutor: User;
  onRespondToMessageRequest: (conversationId: string, accept: boolean) => void;
  activeConv: Conversation;
  iAmRequester: boolean;
  reqStatus: "NONE" | "PENDING" | "ACCEPTED" | "REJECTED";
}

export default function MessageRequestBanner({ requestPendingForMe, interlocutor, onRespondToMessageRequest, activeConv, iAmRequester, reqStatus }: MessageRequestBannerProps) {
  const { t } = useTranslation('messages');
  return (
    <>
              {/* Demande de message — DESTINATAIRE : accepter / refuser. */}
              {requestPendingForMe && (
                <div className="mb-1 p-3 rounded-2xl bg-[#F5F2FD] dark:bg-[#5626A8]/25 border border-[#8656E6]/25 animate-fade-in">
                  <p className="text-[11px] font-bold text-[#5626A8] dark:text-[#D7C9F7] leading-snug">
                    <Trans t={t} i18nKey="request.wants" values={{ name: interlocutor.username }} components={{ b: <span className="font-bold" /> }} />
                  </p>
                  <p className="text-[10px] text-[#7C3AED]/80 dark:text-[#B9A2F1]/70 mt-0.5 leading-snug">
                    {t('request.acceptHint')}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => onRespondToMessageRequest?.(activeConv!.id, true)}
                      className="flex-1 bg-[#7C3AED] hover:bg-[#6A2FCF] text-white text-[11px] font-bold py-2 rounded-xl transition"
                    >
                      {t('request.accept')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondToMessageRequest?.(activeConv!.id, false)}
                      className="flex-1 bg-[#EBE4FB] dark:bg-[#14100D] hover:bg-[#EBE4FB] dark:hover:bg-white/5 text-[#6B5A48] dark:text-[#B8A992] text-[11px] font-bold py-2 rounded-xl transition"
                    >
                      {t('request.decline')}
                    </button>
                  </div>
                </div>
              )}

              {/* Demande de message — INITIATEUR : quota restant (façon TikTok). */}
              {iAmRequester && reqStatus === 'PENDING' && typeof activeConv?.requestMessagesLeft === 'number' && activeConv.requestMessagesLeft > 0 && (
                <p className="mb-1 text-center text-[10px] font-bold text-[#7C3AED] dark:text-[#9B78EA]">
                  {t('request.quotaLeft', { count: formatNumber(activeConv.requestMessagesLeft) })}
                </p>
              )}
    </>
  );
}

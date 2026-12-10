import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import type { RealtimeNotificationToast } from '../notificationMapping';

type ToastStackProps = {
  realtimeToasts: RealtimeNotificationToast[];
  appToasts: { id: string; message: string }[];
  unlockedToasts: any[];
  onDismissRealtime: (id: string) => void;
  onDismissApp: (id: string) => void;
  onDismissUnlocked: (id: string) => void;
};

export default function ToastStack({ realtimeToasts, appToasts, unlockedToasts, onDismissRealtime, onDismissApp, onDismissUnlocked }: ToastStackProps) {
  const { t } = useTranslation('app');
  // Rendu dans <body> au-dessus de TOUT (volet lateral, feuilles, boutique) :
  // un message ne doit jamais etre cache derriere un panneau ouvert.
  return createPortal(
    <>
      {/* TOASTS : notification temps reel en haut, trophees + messages en bas.
          Centres horizontalement, jamais hors de l'ecran (marge 16px). */}
      <div className="fixed left-1/2 -translate-x-1/2 z-[2147483600] flex flex-col gap-3 w-[calc(100vw-32px)] max-w-sm pointer-events-none font-sans" style={{ top: 'calc(16px + env(safe-area-inset-top))' }} aria-live="polite">
        {realtimeToasts.map((toast) => (
          <div
            key={toast.id}
            className="p-4 rounded-2xl border-[1.5px] bg-[#FAF8FD] dark:bg-[#1E1814] border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA] shadow-[0_4px_16px_rgba(124,58,237,0.12)] flex items-start gap-3 pointer-events-auto animate-slide-up w-full"
          >
            <div className="p-2 bg-[#EBE4FB] text-[#6A2FCF] dark:bg-[#5626A8]/40 dark:text-[#D7C9F7] rounded-xl shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-[11px] uppercase tracking-wider font-extrabold text-[#6A2FCF] dark:text-[#B9A2F1] block">
                {t('notification.toastHeading')}
              </span>
              <h4 className="text-[14px] font-serif font-black leading-tight mt-0.5 break-words">{toast.title}</h4>
              <p className="text-[12px] text-[#5C4F44] dark:text-[#B8A992] leading-normal mt-1 break-words">{toast.message}</p>
            </div>
            <button
              onClick={() => onDismissRealtime(toast.id)}
              className="-m-2 h-11 w-11 flex items-center justify-center text-[#6B5A48] dark:text-[#B8A992] text-sm font-black shrink-0"
              aria-label={t('common:close')}
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <div className="fixed left-1/2 -translate-x-1/2 z-[2147483600] flex flex-col gap-3 w-[calc(100vw-32px)] max-w-sm pointer-events-none font-sans" style={{ bottom: 'calc(96px + env(safe-area-inset-bottom))' }} aria-live="polite">
        {appToasts.map((toastItem) => (
          <div key={toastItem.id} role="status" className="px-4 py-3 rounded-2xl border-[1.5px] bg-[#241A14] dark:bg-[#F5F2FD] border-transparent text-[#FAF8FD] dark:text-[#241A14] shadow-[0_4px_16px_rgba(36,26,20,0.18)] flex items-center gap-3 pointer-events-auto animate-slide-up w-full">
            <p className="flex-1 min-w-0 text-[13px] leading-snug break-words">{toastItem.message}</p>
            <button onClick={() => onDismissApp(toastItem.id)} className="-m-2 h-11 w-11 flex items-center justify-center text-sm font-black shrink-0 opacity-80" aria-label={t('common:close')}>✕</button>
          </div>
        ))}
        {unlockedToasts.map(toast => {
          const alertRarity = t(`trophy.rarity.${toast.rarity === 'rare' || toast.rarity === 'epic' || toast.rarity === 'mythic' ? toast.rarity : 'common'}`);
          const accent = toast.rarity === 'mythic' || toast.rarity === 'epic' ? 'border-[#8656E6] dark:border-[#9B78EA]' : 'border-[#ECE7F3] dark:border-[#3A2F27]';
          return (
            <div
              key={toast.id}
              className={`p-4 rounded-2xl border-[1.5px] ${accent} bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] shadow-[0_4px_16px_rgba(124,58,237,0.12)] flex items-start gap-3 pointer-events-auto animate-slide-up w-full`}
            >
              <div className="p-2 bg-[#EBE4FB] dark:bg-[#5626A8]/40 rounded-xl shrink-0" aria-hidden="true">🏆</div>
              <div className="flex-1 min-w-0">
                <span className="text-[11px] uppercase tracking-wider font-extrabold text-[#6A2FCF] dark:text-[#B9A2F1] block">
                  {t('trophy.unlocked', { rarity: alertRarity })}
                </span>
                <h4 className="text-[14px] font-serif font-black leading-tight mt-0.5 break-words">{toast.title}</h4>
                <p className="text-[12px] text-[#5C4F44] dark:text-[#B8A992] leading-normal mt-1 break-words">{toast.realDesc}</p>
              </div>
              <button
                onClick={() => onDismissUnlocked(toast.id)}
                className="-m-2 h-11 w-11 flex items-center justify-center text-[#6B5A48] dark:text-[#B8A992] text-sm font-black shrink-0"
                aria-label={t('common:close')}
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>
    </>,
    document.body,
  );
}

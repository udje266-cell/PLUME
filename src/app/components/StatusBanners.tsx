import { useTranslation } from 'react-i18next';

type StatusBannersProps = {
  isOffline: boolean;
  pendingActions: number;
  serverWaking: boolean;
  showSessionExpired: boolean;
  onReconnect: () => void;
};

export default function StatusBanners({ isOffline, pendingActions, serverWaking, showSessionExpired, onReconnect }: StatusBannersProps) {
  const { t } = useTranslation('app');
  return (
    <>
      {/* Bandeau HORS-LIGNE : visible en haut dès que le réseau tombe. */}
      {isOffline && (
        <div className="fixed top-0 inset-x-0 z-[2147482000] bg-amber-500 text-black text-[11px] font-black uppercase tracking-wider text-center py-1.5 shadow" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          {t('banner.offline')}
          {pendingActions > 0 && ` · ${t('banner.pending', { count: pendingActions })}`}
        </div>
      )}
      {/* De retour en ligne mais file non vide : synchronisation en cours. */}
      {!isOffline && pendingActions > 0 && (
        <div className="fixed top-0 inset-x-0 z-[2147482000] bg-[#7C3AED] text-white text-[11px] font-black uppercase tracking-wider text-center py-1.5 shadow" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          {t('banner.syncing', { count: pendingActions })}
        </div>
      )}
      {/* Réveil du serveur (démarrage à froid du plan gratuit) : écran de marque
          plutôt qu'une page qui semble morte pendant 30-60 s. */}
      {serverWaking && (
        <div className="fixed inset-0 z-[2147482500] bg-[#0E0E14] flex flex-col items-center justify-center gap-6 px-8 text-center animate-fade-in select-none">
          <img
            src="/plume-icon.png"
            alt="PLUME"
            className="w-20 h-20 animate-bounce drop-shadow-[0_0_24px_rgba(124,58,237,0.45)]"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
          />
          <div className="space-y-2">
            <h2 className="text-xl font-black text-white tracking-wide">{t('waking.title')}</h2>
            <p className="text-sm text-[#D7C9F7] leading-relaxed max-w-xs mx-auto">
              {t('waking.body')}
              <br />{t('waking.thanks')}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#9B78EA] animate-pulse" />
            <span className="w-2 h-2 rounded-full bg-[#9B78EA] animate-pulse" style={{ animationDelay: '200ms' }} />
            <span className="w-2 h-2 rounded-full bg-[#9B78EA] animate-pulse" style={{ animationDelay: '400ms' }} />
          </div>
        </div>
      )}

      {/* Session expirée (401 confirmé par sonde) : sans cette bannière, toutes
          les actions échouaient en silence avec une interface « verte ». */}
      {showSessionExpired && (
        <div className="fixed top-0 inset-x-0 z-[2147482001] bg-red-600 text-white text-[11px] font-black uppercase tracking-wider text-center py-1.5 shadow flex items-center justify-center gap-3 px-3" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <span>{t('session.expired')}</span>
          <button
            onClick={onReconnect}
            className="underline decoration-2 underline-offset-2 shrink-0"
          >
            {t('reconnect')}
          </button>
        </div>
      )}
    </>
  );
}

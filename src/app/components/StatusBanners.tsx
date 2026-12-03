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
      {/* Serveur en cours de réveil / injoignable : bandeau DISCRET, le contenu
          en cache reste affiché et utilisable (jamais d'écran bloquant). */}
      {serverWaking && !isOffline && pendingActions === 0 && (
        <div role="status" aria-live="polite" className="fixed bottom-[calc(env(safe-area-inset-bottom)+76px)] left-1/2 -translate-x-1/2 z-[2147482000] flex items-center gap-2 rounded-full bg-[#241A14]/90 px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-lg backdrop-blur-sm animate-fade-in">
          <span className="h-2 w-2 rounded-full bg-[#9B78EA] animate-pulse" aria-hidden="true" />
          {t('waking.banner')}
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

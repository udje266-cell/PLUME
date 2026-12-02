import { useTranslation } from 'react-i18next';

// Session « connectée » mais profil pas encore (re)chargé : on affiche
// un écran d'attente plutôt que de rendre l'app avec un utilisateur
// indéfini — c'était la cause de l'écran noir après connexion
// (MainNavigation/HomeView lisaient currentUser.role sur undefined).
type ProfileLoadingScreenProps = {
  profileRecoveryFailed: boolean;
  onRetry: () => void;
  onReconnect: () => void;
};

export default function ProfileLoadingScreen({ profileRecoveryFailed, onRetry, onReconnect }: ProfileLoadingScreenProps) {
  const { t } = useTranslation('app');
  return (
    <>
      <div className="min-h-screen flex flex-col items-center justify-center gap-5 p-8 text-center">
        <div className="text-4xl animate-pulse">🪶</div>
        {profileRecoveryFailed ? (
          <>
            <p className="text-sm font-bold text-gray-700 dark:text-gray-200">{t('recovery.unreachable')}</p>
            <p className="text-xs text-gray-400 max-w-xs">
              {t('recovery.body')}
            </p>
            <div className="flex flex-col gap-2 w-full max-w-xs">
              <button
                onClick={onRetry}
                className="text-xs font-black uppercase tracking-wider text-white bg-[#7C3AED] px-4 py-3 rounded-xl hover:bg-[#6A2FCF]"
              >
                {t('common:retry')}
              </button>
              <button
                onClick={onReconnect}
                className="text-xs font-black uppercase tracking-wider text-[#6A2FCF] bg-[#EBE4FB] px-4 py-3 rounded-xl hover:bg-[#D7C9F7]"
              >
                {t('reconnect')}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm font-bold text-gray-500 dark:text-gray-300">{t('recovery.loading')}</p>
            <button
              onClick={onReconnect}
              className="text-xs font-black uppercase tracking-wider text-[#6A2FCF] bg-[#EBE4FB] px-4 py-2.5 rounded-xl hover:bg-[#D7C9F7]"
            >
              {t('reconnect')}
            </button>
          </>
        )}
      </div>
    </>
  );
}

// Bandeau « Telechargement de la voix <langue> (xx Mo)… » avec progression et
// bouton Annuler. La lecture continue avec la voix du telephone pendant ce temps.

import { useTranslation } from 'react-i18next';
import { cancelPiperDownload, type PiperDownloadState } from '../../utils/piper/engine';
import { toMegabytes } from '../../utils/piper/voices';
import { languageName } from './usePiperVoice';

interface PiperDownloadBannerProps {
  download: PiperDownloadState | null;
}

export default function PiperDownloadBanner({ download }: PiperDownloadBannerProps) {
  const { t, i18n } = useTranslation('reader');
  if (!download) return null;
  const pct = download.total ? Math.min(100, Math.round((download.loaded / download.total) * 100)) : 0;
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="piper-download"
      className="fixed bottom-24 inset-x-4 z-50 mx-auto max-w-md rounded-2xl p-3 bg-[#FBF7EF] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] dark:border-[#3A2F27] shadow-lg"
    >
      <div className="flex items-center gap-3">
        <p className="flex-1 text-[13px] font-bold">
          {t('audio.piperDownloading', { lang: languageName(download.voice.lang, i18n.language), size: toMegabytes(download.total) })}
        </p>
        <button
          type="button"
          onClick={cancelPiperDownload}
          className="text-[12px] font-black uppercase text-[#7C3AED] min-h-[44px] px-2"
        >
          {t('common:cancel')}
        </button>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-[#EAE0CE] dark:bg-[#2A221C] overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className="h-full bg-[#7C3AED] transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-[11px] opacity-70">{t('audio.piperDownloadHint', { pct })}</p>
    </div>
  );
}

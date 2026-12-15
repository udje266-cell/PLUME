// Parametres > Lecture : voix hors ligne (Piper) — Wi-Fi uniquement, voix
// telechargees avec leur taille, suppression.

import { confirmDelete } from '../ui/ConfirmHost';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getPiperQuality, getWifiOnly, listCachedVoices, piperSupported, removePiperVoice, setPiperQuality, setWifiOnly } from '../../utils/piper/engine';
import { ENGINE_SIZE_BYTES, toMegabytes, type PiperQuality, type PiperVoice } from '../../utils/piper/voices';
import { languageName } from '../reader/usePiperVoice';

export default function PiperVoicesSettings() {
  const { t, i18n } = useTranslation('settings');
  const [wifiOnly, setWifiOnlyState] = useState<boolean>(getWifiOnly);
  const [quality, setQualityState] = useState<PiperQuality>(getPiperQuality);
  const [voices, setVoices] = useState<PiperVoice[] | null>(null);

  useEffect(() => {
    let alive = true;
    listCachedVoices().then((v) => { if (alive) setVoices(v); }).catch(() => { if (alive) setVoices([]); });
    return () => { alive = false; };
  }, []);

  if (!piperSupported()) return null;

  const handleWifi = (on: boolean) => { setWifiOnly(on); setWifiOnlyState(on); };
  const handleQuality = (q: PiperQuality) => { setPiperQuality(q); setQualityState(q); };
  const handleDelete = async (v: PiperVoice) => {
    if (!(await confirmDelete(t('common:confirmDelete.voice')))) return;
    await removePiperVoice(v).catch(() => undefined);
    setVoices(await listCachedVoices().catch(() => []));
  };

  return (
    <div className="space-y-2 pt-2 border-t border-dashed border-[#CDBFAE] dark:border-[#3A2F27]" data-testid="piper-settings">
      <label className="text-[11px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">{t('reading.piper.title')}</label>
      <p className="text-[11px] text-[#8A7A6A] leading-relaxed">{t('reading.piper.desc')}</p>
      <div className="flex items-center justify-between py-1">
        <label htmlFor="piper-wifi-only" className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('reading.piper.wifiOnly')}</label>
        <input
          id="piper-wifi-only"
          type="checkbox"
          role="switch"
          checked={wifiOnly}
          onChange={(e) => handleWifi(e.target.checked)}
          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
        />
      </div>
      <div className="flex items-center justify-between gap-2 py-1">
        <label htmlFor="piper-quality" className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('reading.piper.quality')}</label>
        <select
          id="piper-quality"
          data-testid="piper-quality"
          value={quality}
          onChange={(e) => handleQuality(e.target.value === 'fast' ? 'fast' : 'quality')}
          className="text-sm rounded-lg border border-[#CDBFAE] dark:border-[#3A2F27] bg-transparent px-2 min-h-[44px]"
        >
          <option value="quality">{t('reading.piper.qualityHigh')}</option>
          <option value="fast">{t('reading.piper.qualityFast')}</option>
        </select>
      </div>
      <p className="text-[11px] text-[#8A7A6A] leading-relaxed">{t('reading.piper.qualityHint')}</p>
      {voices && voices.length === 0 && <p className="text-[11px] italic text-[#8A7A6A]">{t('reading.piper.none')}</p>}
      {voices && voices.length > 0 && (
        <ul className="space-y-1">
          {voices.map((v) => (
            <li key={v.key} className="flex items-center justify-between gap-2 text-[12px]">
              <span>
                {t('reading.piper.voiceLine', {
                  lang: languageName(v.lang, i18n.language),
                  gender: t(`reading.piper.${v.gender}`),
                  size: toMegabytes(v.sizeBytes),
                })}
              </span>
              <button type="button" onClick={() => handleDelete(v)} className="text-[11px] uppercase font-black text-[#7C3AED] min-h-[44px] px-2">
                {t('common:delete')}
              </button>
            </li>
          ))}
          <li className="text-[11px] text-[#8A7A6A]">{t('reading.piper.engine', { size: toMegabytes(ENGINE_SIZE_BYTES) })}</li>
        </ul>
      )}
    </div>
  );
}

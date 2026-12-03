// Parametres > Lecture : afficher le temps de demarrage audio (diagnostic).

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAudioDiagEnabled, setAudioDiagEnabled } from '../../utils/audioDiag';

export default function AudioDiagSetting() {
  const { t } = useTranslation('settings');
  const [on, setOn] = useState<boolean>(getAudioDiagEnabled);
  const handleChange = (v: boolean) => { setAudioDiagEnabled(v); setOn(v); };
  return (
    <div className="flex items-center justify-between gap-2 py-1">
      <label htmlFor="audio-diag" className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('reading.audioDiag')}</label>
      <input
        id="audio-diag"
        data-testid="audio-diag"
        type="checkbox"
        role="switch"
        checked={on}
        onChange={(e) => handleChange(e.target.checked)}
        className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
      />
    </div>
  );
}

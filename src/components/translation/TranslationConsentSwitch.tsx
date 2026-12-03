import React from 'react';
import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import { useFeatures } from '../../utils/features';

type Props = {
  checked: boolean;
  onChange: (value: boolean) => void;
};

/** Interrupteur auteur : autoriser la traduction automatique de l'œuvre. */
export default function TranslationConsentSwitch({ checked, onChange }: Props) {
  const { t } = useTranslation('translation-feature');
  const { aiTranslation } = useFeatures();
  return (
    <div className="flex items-start justify-between gap-4 rounded-[20px] bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] px-4 py-3">
      <div className="min-w-0">
        <p id="allow-translation-label" className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('author.switchLabel')}</p>
        <p id="allow-translation-help" className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] mt-0.5">{t('author.switchHelp')}</p>
        {!aiTranslation && <p className="flex items-start gap-1 text-[12px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1] mt-1"><Lock className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />{t('author.comingSoon')}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby="allow-translation-label"
        aria-describedby="allow-translation-help"
        onClick={() => onChange(!checked)}
        className={`relative shrink-0 w-11 h-6 mt-0.5 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${checked ? 'bg-[#7C3AED] dark:bg-[#B9A2F1]' : 'bg-[#EBE4FB] dark:bg-[#3A2F27]'}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  );
}

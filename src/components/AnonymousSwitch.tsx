/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interrupteur auteur : publier l'histoire de maniere anonyme. Les autres
 * membres voient « Anonyme » a la place du nom et de la photo ; seul l'auteur
 * (et l'administration) voit qui l'a ecrite.
 */

import { useTranslation } from 'react-i18next';
import { EyeOff } from 'lucide-react';

type Props = {
  checked: boolean;
  onChange: (value: boolean) => void;
};

export default function AnonymousSwitch({ checked, onChange }: Props) {
  const { t } = useTranslation('write');
  return (
    <div className="flex items-start justify-between gap-4 rounded-[20px] bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] px-4 py-3">
      <div className="min-w-0">
        <p id="anonymous-story-label" className="flex items-center gap-1.5 text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA]">
          <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {t('form.anonymousLabel')}
        </p>
        <p id="anonymous-story-help" className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] mt-0.5">{t('form.anonymousHelp')}</p>
      </div>
      <button
        type="button"
        role="switch"
        id="story-anonymous-switch"
        aria-checked={checked}
        aria-labelledby="anonymous-story-label"
        aria-describedby="anonymous-story-help"
        onClick={() => onChange(!checked)}
        className={`relative shrink-0 w-11 h-6 mt-0.5 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${checked ? 'bg-[#7C3AED] dark:bg-[#B9A2F1]' : 'bg-[#EBE4FB] dark:bg-[#3A2F27]'}`}
      >
        <span className={`absolute top-0.5 start-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5 rtl:-translate-x-5' : ''}`} />
      </button>
    </div>
  );
}

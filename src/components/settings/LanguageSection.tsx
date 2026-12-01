import React from 'react';
import { Check } from 'lucide-react';
import { SettingsCard, SettingsNote } from './ui';

export default function LanguageSection() {
  return (
    <>
      <SettingsCard className="flex items-center justify-between">
        <div>
          <p className="text-[15px] font-semibold text-[#241A14] dark:text-[#F1E8DA]">Langue de l’application</p>
          <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">Français</p>
        </div>
        <Check className="w-5 h-5 text-[#7C3AED] dark:text-[#B9A2F1]" aria-hidden="true" />
      </SettingsCard>
      <SettingsNote>D’autres langues arriveront bientôt. Les dates s’affichent au format français.</SettingsNote>
    </>
  );
}

import React from 'react';
import { useTranslation } from 'react-i18next';
import { STORY_LICENSES, type StoryLicense } from '../../utils/storyLicense';

interface LicensePickerProps {
  value: StoryLicense;
  onChange: (value: StoryLicense) => void;
}

/** Sélecteur « Droits d'auteur » (création / édition d'une œuvre). */
export default function LicensePicker({ value, onChange }: LicensePickerProps) {
  const { t } = useTranslation('license');
  return (
    <fieldset className="rounded-[20px] bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] px-4 py-3">
      <legend className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA] px-1">{t('picker.label')}</legend>
      <div className="flex flex-col gap-2 mt-1" role="radiogroup">
        {STORY_LICENSES.map((l) => (
          <label key={l} className="flex items-start gap-2 cursor-pointer">
            <input type="radio" name="story-license" value={l} checked={value === l} onChange={() => onChange(l)} className="mt-1 accent-[#7C3AED]" data-testid={`license-${l}`} />
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold text-[#241A14] dark:text-[#F1E8DA]">{t(`options.${l}.name`)}</span>
              <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{t(`options.${l}.desc`)}</span>
            </span>
          </label>
        ))}
      </div>
      <a href="https://creativecommons.org/share-your-work/cclicenses/" target="_blank" rel="noopener noreferrer" className="inline-block mt-2 text-[12px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1] underline">{t('picker.learnMore')}</a>
    </fieldset>
  );
}

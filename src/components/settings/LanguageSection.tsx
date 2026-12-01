import React from 'react';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  NATIVE_LANGUAGE_NAMES, SUPPORTED_LANGUAGES, changeAppLanguage, getCurrentLanguage, isRtl,
} from '../../i18n';
import { SettingsNote } from './ui';

/** Choix de la langue : changement immédiat, mémorisé dans `plume_lang`. */
export default function LanguageSection() {
  const { t, i18n } = useTranslation('settings');
  const current = getCurrentLanguage();
  void i18n.language; // re-rendu au changement de langue

  return (
    <>
      <div
        role="radiogroup"
        aria-label={t('language.groupLabel')}
        className="rounded-[18px] bg-white dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] divide-y divide-[#ECE7F3] dark:divide-[#3A2F27] overflow-hidden"
      >
        {SUPPORTED_LANGUAGES.map((lang) => {
          const selected = lang === current;
          return (
            <button
              key={lang}
              type="button"
              role="radio"
              aria-checked={selected}
              lang={lang}
              dir={isRtl(lang) ? 'rtl' : 'ltr'}
              onClick={() => { void changeAppLanguage(lang); }}
              className="w-full min-h-[52px] px-4 flex items-center gap-3 text-start hover:bg-[#F5F2FD] dark:hover:bg-[#2A221C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7C3AED]"
            >
              <span className={`flex-1 text-[15px] text-[#241A14] dark:text-[#F1E8DA] ${selected ? 'font-semibold' : ''}`}>
                {NATIVE_LANGUAGE_NAMES[lang]}
              </span>
              {selected && <Check className="w-5 h-5 text-[#7C3AED] dark:text-[#B9A2F1]" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <SettingsNote>{t('language.note')}</SettingsNote>
    </>
  );
}

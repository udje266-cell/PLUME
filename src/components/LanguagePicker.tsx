import React from 'react';
import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  NATIVE_LANGUAGE_NAMES, SUPPORTED_LANGUAGES, changeAppLanguage, getCurrentLanguage, isSupportedLanguage,
} from '../i18n';

interface LanguagePickerProps {
  className?: string;
}

/** Sélecteur de langue compact (écran de connexion). Changement immédiat et mémorisé. */
export default function LanguagePicker({ className = '' }: LanguagePickerProps) {
  const { t, i18n } = useTranslation('common');
  void i18n.language; // re-rendu au changement de langue
  const current = getCurrentLanguage();

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    if (isSupportedLanguage(value)) void changeAppLanguage(value);
  };

  return (
    <label className={`relative inline-flex items-center gap-1.5 min-h-[44px] ps-3 pe-2 rounded-full text-[13px] font-semibold text-[#6B5A48] dark:text-[#B8A992] hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814] focus-within:ring-2 focus-within:ring-[#7C3AED] ${className}`}>
      <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span className="sr-only">{t('chooseLanguage')}</span>
      <select
        value={current}
        onChange={handleChange}
        className="appearance-none bg-transparent pe-1 outline-none cursor-pointer text-inherit"
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option key={lang} value={lang} lang={lang}>{NATIVE_LANGUAGE_NAMES[lang]}</option>
        ))}
      </select>
    </label>
  );
}

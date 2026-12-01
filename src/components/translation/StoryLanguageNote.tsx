import React from 'react';
import { useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import { STORY_LANGUAGE_NAMES, isTranslationLanguage, normalizeStoryLanguage } from '../../utils/storyLanguage';

type Props = { language: unknown; allowTranslation?: boolean };

/** Mention discrète sur la fiche : langue de l'œuvre + « Traduction disponible ». */
export default function StoryLanguageNote({ language, allowTranslation }: Props) {
  const { t } = useTranslation('translation-feature');
  const code = normalizeStoryLanguage(language);
  const name = isTranslationLanguage(code) ? STORY_LANGUAGE_NAMES[code] : code;
  return (
    <span className="flex items-center gap-1">
      <Languages className="w-3.5 h-3.5" />
      {name}
      {allowTranslation !== false && <span className="text-[#7C3AED] dark:text-[#B9A2F1]">· {t('detail.available')}</span>}
    </span>
  );
}

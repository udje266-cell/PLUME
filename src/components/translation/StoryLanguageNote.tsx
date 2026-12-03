import React from 'react';
import { useTranslation } from 'react-i18next';
import { Languages, Lock } from 'lucide-react';
import { useFeatures } from '../../utils/features';
import { STORY_LANGUAGE_NAMES, isTranslationLanguage, normalizeStoryLanguage } from '../../utils/storyLanguage';

type Props = { language: unknown; allowTranslation?: boolean };

/** Mention discrète sur la fiche : langue de l'œuvre + « Traduction disponible ». */
export default function StoryLanguageNote({ language, allowTranslation }: Props) {
  const { t } = useTranslation('translation-feature');
  const { aiTranslation } = useFeatures();
  const code = normalizeStoryLanguage(language);
  const name = isTranslationLanguage(code) ? STORY_LANGUAGE_NAMES[code] : code;
  return (
    <span className="flex items-center gap-1">
      <Languages className="w-3.5 h-3.5" />
      {name}
      {aiTranslation && allowTranslation !== false && <span className="text-[#7C3AED] dark:text-[#B9A2F1]">· {t('detail.available')}</span>}
      {!aiTranslation && allowTranslation !== false && (
        <span className="inline-flex items-center gap-1 opacity-60" data-testid="translation-locked">
          · <Lock className="w-3 h-3" aria-hidden="true" /> {t('detail.comingSoon')}
        </span>
      )}
    </span>
  );
}

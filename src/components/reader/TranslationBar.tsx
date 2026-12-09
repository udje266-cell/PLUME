import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Languages, Loader2, ChevronDown, Lock } from 'lucide-react';
import { STORY_LANGUAGE_NAMES, type TranslationLanguage } from '../../utils/storyLanguage';

interface TranslationBarProps {
  targets: TranslationLanguage[];
  defaultTarget: TranslationLanguage;
  target: TranslationLanguage | null;
  translated: boolean;
  loading: boolean;
  error: string | null;
  paragraphFeaturesOff: boolean;
  onTranslate: (lang: TranslationLanguage) => void;
  onShowOriginal: () => void;
  /** Traduction IA desactivee cote serveur : bouton grise avec cadenas. */
  locked?: boolean;
}

/** Bouton « Traduire en … » (+ menu de langues) et bandeau « Traduction automatique ». */
export default function TranslationBar({
  targets, defaultTarget, target, translated, loading, error, paragraphFeaturesOff, onTranslate, onShowOriginal, locked = false,
}: TranslationBarProps) {
  const { t } = useTranslation('translation-feature');
  const [menuOpen, setMenuOpen] = useState(false);
  const pick = (lang: TranslationLanguage) => { setMenuOpen(false); onTranslate(lang); };

  if (locked) {
    return (
      <div className="mb-8 flex flex-col items-center gap-1.5">
        <button
          type="button"
          disabled
          aria-disabled="true"
          data-testid="translate-locked"
          title={t('lockedHint')}
          className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#7C3AED] dark:text-[#B9A2F1] text-[13px] font-bold opacity-50 cursor-not-allowed"
        >
          <Lock className="w-4 h-4" aria-hidden="true" />
          {t('translateTo', { lang: STORY_LANGUAGE_NAMES[defaultTarget] })}
        </button>
        <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992]">{t('lockedHint')}</p>
      </div>
    );
  }

  if (target && (translated || loading)) {
    return (
      <div className="mb-8 rounded-[16px] px-4 py-2.5 text-[12px] bg-[#F5F2FD] dark:bg-[#1E1814] text-[#6B5A48] dark:text-[#B8A992] border border-[#ECE7F3] dark:border-[#3A2F27]" role="status">
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          {loading ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7C3AED] dark:text-[#B9A2F1]" />
              {t('loading', { lang: STORY_LANGUAGE_NAMES[target] })}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <Languages className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#B9A2F1]" />
              {t('banner', { lang: STORY_LANGUAGE_NAMES[target] })}
            </span>
          )}
          <span aria-hidden="true">·</span>
          <button type="button" onClick={onShowOriginal} className="font-bold text-[#7C3AED] dark:text-[#B9A2F1] underline-offset-2 hover:underline min-h-[32px]">
            {t('showOriginal')}
          </button>
        </div>
        {translated && paragraphFeaturesOff && (
          <p className="mt-1 text-center text-[11px]">{t('featuresDisabled')}</p>
        )}
      </div>
    );
  }

  return (
    <div className="mb-8 flex flex-col items-center gap-1.5">
      <div className="relative inline-flex rounded-full bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#7C3AED] dark:text-[#B9A2F1] text-[13px] font-bold">
        <button type="button" onClick={() => pick(defaultTarget)} className="inline-flex items-center gap-1.5 ps-4 pe-3 min-h-[40px]">
          <Languages className="w-4 h-4" />
          {t('translateTo', { lang: STORY_LANGUAGE_NAMES[defaultTarget] })}
        </button>
        {targets.length > 1 && (
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={t('otherLanguage')}
            className="px-2.5 min-h-[40px] border-l border-[#EBE4FB] dark:border-[#3A2F27]"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        )}
        {menuOpen && (
          <div role="menu" className="absolute top-full mt-1 left-1/2 -translate-x-1/2 z-20 min-w-[180px] rounded-[16px] py-1 bg-white dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_4px_16px_rgba(124,58,237,0.12)]">
            <p className="px-3 pt-1 pb-1 text-[11px] font-semibold text-[#6B5A48] dark:text-[#B8A992]">{t('translateToMenu')}</p>
            {targets.map((l) => (
              <button
                key={l}
                type="button"
                role="menuitem"
                onClick={() => pick(l)}
                className="block w-full text-start px-3 py-2 text-[13px] text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F5F2FD] dark:hover:bg-[#14100D]"
              >
                {STORY_LANGUAGE_NAMES[l]}
              </button>
            ))}
          </div>
        )}
      </div>
      {error && (
        <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992]" role="alert">{t(`error.${error}`)}</p>
      )}
    </div>
  );
}

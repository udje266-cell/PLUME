import React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { SettingsCard, SettingsNote } from './ui';

export default function TermsSection() {
  const { t } = useTranslation('settings');
  return (
    <>
      <SettingsCard>
        <p className="font-serif text-[15px] leading-relaxed text-[#241A14] dark:text-[#F1E8DA]">{t('terms.summary')}</p>
      </SettingsCard>
      <SettingsNote>
        <Trans
          t={t}
          i18nKey="terms.fullVersion"
          components={{ a: <a href="/terms.html" target="_blank" rel="noopener noreferrer" className="text-[#7C3AED] dark:text-[#B9A2F1] underline" /> }}
        />
      </SettingsNote>
    </>
  );
}

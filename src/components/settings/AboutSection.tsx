import React from 'react';
import { useTranslation } from 'react-i18next';
import type { SettingsSectionId } from './types';
import { SettingsCard } from './ui';
import LicensesCredits from './LicensesCredits';

import { APP_VERSION } from '../../appVersion';
export { APP_VERSION };

export default function AboutSection({ onOpenSection }: { onOpenSection: (id: SettingsSectionId) => void }) {
  const { t } = useTranslation('settings');
  return (
    <>
      <SettingsCard className="text-center py-8">
        <p className="font-serif text-3xl font-semibold text-[#7C3AED] dark:text-[#B9A2F1]">PLUME</p>
        <p className="font-serif italic text-[14px] text-[#6B5A48] dark:text-[#B8A992] mt-1">{t('about.tagline')}</p>
        <p className="text-[13px] text-[#9A8F86] mt-4">{t('about.version', { version: APP_VERSION })}</p>
      </SettingsCard>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => onOpenSection('terms')} className="px-4 rounded-full bg-[#F5F2FD] dark:bg-[#1E1814] text-[13px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1]">{t('sections.terms.title')}</button>
        <button type="button" onClick={() => onOpenSection('privacy-policy')} className="px-4 rounded-full bg-[#F5F2FD] dark:bg-[#1E1814] text-[13px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1]">{t('sections.privacy-policy.title')}</button>
      </div>
      <LicensesCredits />
    </>
  );
}

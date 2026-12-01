import React from 'react';
import type { SettingsSectionId } from './types';
import { SettingsCard } from './ui';

export const APP_VERSION = '1.4.0';

export default function AboutSection({ onOpenSection }: { onOpenSection: (id: SettingsSectionId) => void }) {
  return (
    <>
      <SettingsCard className="text-center py-8">
        <p className="font-serif text-3xl font-semibold text-[#7C3AED] dark:text-[#B9A2F1]">PLUME</p>
        <p className="font-serif italic text-[14px] text-[#6B5A48] dark:text-[#B8A992] mt-1">Écritures & Lectures</p>
        <p className="text-[13px] text-[#9A8F86] mt-4">Version {APP_VERSION}</p>
      </SettingsCard>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => onOpenSection('terms')} className="px-4 rounded-full bg-[#F5F2FD] dark:bg-[#1E1814] text-[13px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1]">Conditions d’utilisation</button>
        <button type="button" onClick={() => onOpenSection('privacy-policy')} className="px-4 rounded-full bg-[#F5F2FD] dark:bg-[#1E1814] text-[13px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1]">Politique de confidentialité</button>
      </div>
    </>
  );
}

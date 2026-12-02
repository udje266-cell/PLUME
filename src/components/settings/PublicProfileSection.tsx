import React from 'react';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { User } from '../../types';
import type { SettingsSectionId } from './types';
import { SettingsCard, SettingsNote } from './ui';
import { toHandle } from '../ProfileView';

interface Props {
  currentUser: User;
  onOpenSection: (id: SettingsSectionId) => void;
  onClose: () => void;
}

/** Aperçu de ce que la communauté voit + raccourcis vers les réglages concernés. */
export default function PublicProfileSection({ currentUser, onOpenSection, onClose }: Props) {
  const { t } = useTranslation('settings');
  const links: { id: SettingsSectionId; label: string }[] = [
    { id: 'account', label: t('publicProfile.editName') },
    { id: 'privacy', label: t('publicProfile.chooseVisible') },
  ];
  return (
    <>
      <SettingsCard className="flex items-center gap-4">
        <div className="w-16 h-16 shrink-0 rounded-full overflow-hidden bg-[#9B78EA] text-white flex items-center justify-center font-serif text-2xl">
          {currentUser.avatar
            ? <img src={currentUser.avatar} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            : currentUser.username.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="font-serif text-lg font-semibold text-[#241A14] dark:text-[#F1E8DA] truncate">@{toHandle(currentUser.username)}</p>
          <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] line-clamp-3">{currentUser.bio || t('publicProfile.noBio')}</p>
          <p className="text-[12px] mt-1 text-[#7C3AED] dark:text-[#B9A2F1] font-semibold">
            {currentUser.privateProfile ? t('publicProfile.private') : t('publicProfile.public')}
          </p>
        </div>
      </SettingsCard>
      <SettingsNote>{t('publicProfile.photoNote')}</SettingsNote>
      <ul className="rounded-[18px] bg-white dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] divide-y divide-[#ECE7F3] dark:divide-[#3A2F27] overflow-hidden">
        {links.map((l) => (
          <li key={l.id}>
            <button type="button" onClick={() => onOpenSection(l.id)} className="w-full min-h-[48px] px-4 flex items-center justify-between text-start text-[15px] text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F5F2FD] dark:hover:bg-[#2A221C]">
              {l.label}<ChevronRight className="w-4 h-4 text-[#9A8F86] rtl:rotate-180" aria-hidden="true" />
            </button>
          </li>
        ))}
        <li>
          <button type="button" onClick={onClose} className="w-full min-h-[48px] px-4 flex items-center justify-between text-start text-[15px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1] hover:bg-[#F5F2FD] dark:hover:bg-[#2A221C]">
            {t('publicProfile.viewProfile')}<ChevronRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </>
  );
}

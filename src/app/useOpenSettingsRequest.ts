import type { AppTab } from './types';
import React, { useState, useEffect } from 'react';
import { type SettingsSectionId, SETTINGS_SECTION_IDS } from '../components/settings/types';
import { type User, type Story } from '../types';

export interface UseOpenSettingsRequestDeps {
  setViewedUser: React.Dispatch<React.SetStateAction<User | null>>;
  setSelectedStoryForReading: React.Dispatch<React.SetStateAction<Story | null>>;
  setSelectedStoryForDetail: React.Dispatch<React.SetStateAction<Story | null>>;
  setIsSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveTab: React.Dispatch<React.SetStateAction<AppTab>>;
}

export function useOpenSettingsRequest({ setViewedUser, setSelectedStoryForReading, setSelectedStoryForDetail, setIsSidebarOpen, setActiveTab }: UseOpenSettingsRequestDeps) {
  // Ouverture des Paramètres depuis n'importe où :
  // window.dispatchEvent(new CustomEvent('plume:open-settings', { detail: { section: 'privacy' } })).
  // (plume:navigate est géré par MainNavigation, pas ici.)
  const [openSettingsRequest, setOpenSettingsRequest] = useState<{ section: SettingsSectionId | null; nonce: number } | null>(null);
  useEffect(() => {
    const onOpenSettings = (e: Event) => {
      const raw = (e as CustomEvent<{ section?: unknown } | undefined>).detail?.section;
      const id = raw === 'security' ? 'privacy' : raw;
      const section = typeof id === 'string' && SETTINGS_SECTION_IDS.includes(id as SettingsSectionId) ? (id as SettingsSectionId) : null;
      setViewedUser(null);
      setSelectedStoryForReading(null);
      setSelectedStoryForDetail(null);
      setIsSidebarOpen(false);
      setActiveTab('profile');
      setOpenSettingsRequest({ section, nonce: Date.now() });
    };
    window.addEventListener('plume:open-settings', onOpenSettings);
    return () => window.removeEventListener('plume:open-settings', onOpenSettings);
  }, []);

  return { openSettingsRequest };
}

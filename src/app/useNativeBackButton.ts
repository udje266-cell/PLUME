import type { AppTab } from './types';
import React, { useEffect } from 'react';
import { type User, type Story } from '../types';

export interface UseNativeBackButtonDeps {
  isSidebarOpen: boolean;
  setIsSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  selectedStoryForReading: Story | null;
  setSelectedStoryForReading: React.Dispatch<React.SetStateAction<Story | null>>;
  setStartChapterIndex: React.Dispatch<React.SetStateAction<number | null>>;
  selectedStoryForDetail: Story | null;
  setSelectedStoryForDetail: React.Dispatch<React.SetStateAction<Story | null>>;
  viewedUser: User | null;
  closeViewedProfile: () => void;
  chatFullscreen: boolean;
  setChatFullscreen: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveConversationId: React.Dispatch<React.SetStateAction<string>>;
  activeTab: AppTab;
  setActiveTab: React.Dispatch<React.SetStateAction<AppTab>>;
}

export function useNativeBackButton({ isSidebarOpen, setIsSidebarOpen, selectedStoryForReading, setSelectedStoryForReading, setStartChapterIndex, selectedStoryForDetail, setSelectedStoryForDetail, viewedUser, closeViewedProfile, chatFullscreen, setChatFullscreen, setActiveConversationId, activeTab, setActiveTab }: UseNativeBackButtonDeps) {
  // Gestion du bouton retour physique Android (déclenché depuis utils/native).
  // On ferme l'élément ouvert le plus prioritaire ; si rien n'est ouvert, on
  // renvoie false pour laisser l'app se fermer.
  useEffect(() => {
    (window as any).__plumeHandleBack = (): boolean => {
      // 1. Donne D'ABORD la main aux surcouches montées (éditeur immersif,
      //    modals de WriteView…) via un événement annulable : celle qui est
      //    ouverte se ferme et consomme le retour. Sans ça, un retour physique
      //    en pleine écriture renvoyait à l'accueil (voire quittait l'app).
      const ev = new CustomEvent('plume-back', { cancelable: true });
      window.dispatchEvent(ev);
      if (ev.defaultPrevented) return true;
      // 2. Sinon, comportement global.
      if (isSidebarOpen) { setIsSidebarOpen(false); return true; }
      if (selectedStoryForReading) { setSelectedStoryForReading(null); setStartChapterIndex(null); return true; }
      if (selectedStoryForDetail) { setSelectedStoryForDetail(null); return true; }
      if (viewedUser) { closeViewedProfile(); return true; }
      // Conversation ouverte en plein écran : on revient à la LISTE des
      // messages (comme WhatsApp), pas à l'accueil.
      if (chatFullscreen) { setChatFullscreen(false); setActiveConversationId(''); return true; }
      if (activeTab !== 'home') { setActiveTab('home'); return true; }
      return false;
    };
    return () => { delete (window as any).__plumeHandleBack; };
    // Pas de tableau de dépendances : le handler est réinstallé à chaque rendu
    // pour toujours lire l'état courant (évite les closures périmées, ex. fiche
    // d'œuvre ouverte non vue → retour à l'accueil au lieu de fermer la fiche).
  });

  return {  };
}

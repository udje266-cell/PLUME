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

// Derniere fenetre modale qu'un retour a tente de fermer.
let lastClosedDialog: HTMLElement | null = null;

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
      // 2. Fenetre modale ouverte (fiche trophee, choix de vitrine, signalement,
      //    listes...) : on la ferme comme un toucher sur son fond, au lieu de
      //    changer d'ecran derriere elle.
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]'))
        .filter((d) => {
          // Uniquement une fenetre REELLEMENT a l'ecran (le menu lateral reste
          // monte, hors champ, quand il est ferme).
          if (d.closest('[aria-hidden="true"], [inert]')) return false;
          const r = d.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) return false;
          if (r.right <= 0 || r.left >= window.innerWidth || r.bottom <= 0 || r.top >= window.innerHeight) return false;
          const cs = getComputedStyle(d);
          return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
        });
      const top = dialogs[dialogs.length - 1];
      // Si la meme fenetre est toujours la apres un premier retour (fond non
      // cliquable), on ne bloque pas : on passe au comportement global.
      if (top?.parentElement && top.parentElement !== document.body && lastClosedDialog !== top) {
        lastClosedDialog = top;
        top.parentElement.click();
        return true;
      }
      lastClosedDialog = null;
      // 3. Sinon, comportement global.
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

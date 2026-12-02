import React, { useEffect, useRef } from 'react';
import type { Message } from '../../../types';
import { Capacitor } from '@capacitor/core';

interface UseThreadNavigationDeps {
  activeConversationId: string;
  activeGroupId: string;
  setActiveGroupId: React.Dispatch<React.SetStateAction<string>>;
  setActiveConversationId: (id: string) => void;
  mobileShowThread: boolean;
  setMobileShowThread: React.Dispatch<React.SetStateAction<boolean>>;
  isMobile: boolean;
  showGroupSettings: boolean;
  setShowGroupSettings: React.Dispatch<React.SetStateAction<boolean>>;
  showConversationMenu: boolean;
  setShowConversationMenu: React.Dispatch<React.SetStateAction<boolean>>;
  actionMsg: Message;
  setActionMsg: React.Dispatch<React.SetStateAction<Message>>;
  showAttachments: boolean;
  setShowAttachments: React.Dispatch<React.SetStateAction<boolean>>;
  showEmojiPicker: boolean;
  setShowEmojiPicker: React.Dispatch<React.SetStateAction<boolean>>;
  showStickers: boolean;
  setShowStickers: React.Dispatch<React.SetStateAction<boolean>>;
  showBookPicker: boolean;
  setShowBookPicker: React.Dispatch<React.SetStateAction<boolean>>;
  showBgPicker: boolean;
  setShowBgPicker: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useThreadNavigation({ activeConversationId, activeGroupId, setActiveGroupId, setActiveConversationId, mobileShowThread, setMobileShowThread, isMobile, showGroupSettings, setShowGroupSettings, showConversationMenu, setShowConversationMenu, actionMsg, setActionMsg, showAttachments, setShowAttachments, showEmojiPicker, setShowEmojiPicker, showStickers, setShowStickers, showBookPicker, setShowBookPicker, showBgPicker, setShowBgPicker }: UseThreadNavigationDeps) {
  // If conversation changes, open thread on mobile
  useEffect(() => {
    if (activeConversationId) {
      setMobileShowThread(true);
    }
  }, [activeConversationId]);

  // Fermeture UNIQUE du fil (bouton retour de l'en-tete, retour Android,
  // retour navigateur). Avant, le retour Android passait par App qui vidait
  // activeConversationId SANS fermer le fil local (mobileShowThread restait
  // vrai) : on retombait sur un fil vide « Ta conversation commence ici ».
  const closeThread = React.useCallback(() => {
    setMobileShowThread(false);
    setActiveGroupId(null);
    setActiveConversationId('');
  }, [setActiveConversationId]);

  // Fil ouvert mais plus rien a afficher (conversation supprimee / videe de
  // l'exterieur) : on revient a la liste plutot que d'afficher un fil fantome.
  useEffect(() => {
    if (mobileShowThread && !activeConversationId && !activeGroupId) setMobileShowThread(false);
  }, [mobileShowThread, activeConversationId, activeGroupId]);

  // Retour physique Android (App emet `plume-back`, annulable) : la
  // messagerie consomme le retour tant qu'un fil est ouvert sur mobile.
  const threadOpenOnMobile = isMobile && mobileShowThread;
  // Le retour ferme d'abord la surcouche ouverte dans le fil (reglages du club,
  // menu, actions d'un message, panneaux), puis le fil lui-meme.
  const backInThreadRef = useRef<() => void>(() => {});
  backInThreadRef.current = () => {
    if (showGroupSettings) { setShowGroupSettings(false); return; }
    if (showConversationMenu) { setShowConversationMenu(false); return; }
    if (actionMsg) { setActionMsg(null); return; }
    if (showAttachments || showEmojiPicker || showStickers || showBookPicker || showBgPicker) {
      setShowAttachments(false); setShowEmojiPicker(false); setShowStickers(false); setShowBookPicker(false); setShowBgPicker(false);
      return;
    }
    closeThread();
  };
  useEffect(() => {
    if (!threadOpenOnMobile) return;
    const onBack = (e: Event) => { e.preventDefault(); backInThreadRef.current(); };
    window.addEventListener('plume-back', onBack);
    return () => window.removeEventListener('plume-back', onBack);
  }, [threadOpenOnMobile, closeThread]);

  // Retour NAVIGATEUR (web/PWA) : une entree d'historique est poussee a
  // l'ouverture du fil ; « precedent » la retire et ramene a la liste.
  const threadHistoryOpenRef = useRef(false);
  useEffect(() => {
    if (!threadOpenOnMobile || Capacitor.isNativePlatform()) return;
    threadHistoryOpenRef.current = true;
    const hasMarker = () => !!(window.history.state as { plumeChat?: boolean } | null)?.plumeChat;
    if (!hasMarker()) window.history.pushState({ ...(window.history.state || {}), plumeChat: true }, '');
    const onPop = () => { if (!hasMarker()) closeThread(); };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      threadHistoryOpenRef.current = false;
      // Fermeture par l'app (bouton, retour Android, changement d'onglet) : on
      // retire l'entree poussee. Differe pour ignorer le double montage StrictMode.
      window.setTimeout(() => {
        if (!threadHistoryOpenRef.current && hasMarker()) window.history.back();
      }, 0);
    };
  }, [threadOpenOnMobile, closeThread]);
  return { closeThread, threadOpenOnMobile, backInThreadRef, threadHistoryOpenRef };
}

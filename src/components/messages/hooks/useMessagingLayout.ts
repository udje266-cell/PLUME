import { useState, useEffect, useRef } from 'react';

interface UseMessagingLayoutDeps {
  mobileShowThread: boolean;
  onChatFullscreen: (open: boolean) => void;
}

export function useMessagingLayout({ mobileShowThread, onChatFullscreen }: UseMessagingLayoutDeps) {
  // Recherche dans la liste des discussions / groupes.
  // Mobile ? (uniquement sur changement de point de rupture → stable, ne se
  // declenche PAS a l'ouverture du clavier). Sert au plein ecran de la discussion.
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setIsMobile(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);

  // Discussion ouverte en PLEIN ECRAN sur mobile → on prévient App pour masquer
  // l'en-tete + la barre du bas de l'app (comportement WhatsApp). La zone de
  // saisie reste dans le portal, donc non affectee.
  const mobileShowThread_signal = isMobile && mobileShowThread;
  useEffect(() => {
    onChatFullscreen?.(mobileShowThread_signal);
    return () => onChatFullscreen?.(false);
  }, [mobileShowThread_signal, onChatFullscreen]);
  // Hauteur du panneau messagerie = 100dvh - en-tête de l'app - barre du bas.
  // Les deux offsets sont mesurés et exposés en variables CSS ; comme on part de
  // 100dvh, le clavier (WebView redimensionnée) réduit la hauteur → la zone de
  // saisie reste TOUJOURS visible, et l'en-tête reste collé au corps.
  const messagingCardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const setVars = () => {
      const root = document.documentElement;
      const top = messagingCardRef.current?.getBoundingClientRect().top;
      const navH = document.getElementById('plume-bottom-nav')?.offsetHeight;
      if (typeof top === 'number' && top >= 0 && top < 400) root.style.setProperty('--plume-msg-top', `${Math.round(top)}px`);
      if (navH) root.style.setProperty('--plume-nav-h', `${Math.round(navH)}px`);
      // Hauteur calculee uniquement depuis le haut de la carte et la barre du bas :
      // l'ancien correctif cumulatif rapetissait la carte a chaque mesure.
      root.style.setProperty('--plume-msg-extra', '0px');
    };
    setVars();
    const t1 = window.setTimeout(setVars, 200);
    const t2 = window.setTimeout(setVars, 600);
    window.addEventListener('resize', setVars);
    window.addEventListener('orientationchange', setVars);
    return () => {
      clearTimeout(t1); clearTimeout(t2);
      window.removeEventListener('resize', setVars);
      window.removeEventListener('orientationchange', setVars);
    };
  }, []);
  return { isMobile, setIsMobile, mobileShowThread_signal, messagingCardRef };
}

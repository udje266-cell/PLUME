import React, { useEffect } from 'react';
import { mergeServerStickers } from '../utils/stickers';
import { initPushNotifications } from '../utils/push';
import { ensureWebPush } from '../utils/pwa';
import { unreadMessages } from '../utils/inbox';
import { setUnreadBadge } from '../utils/notify';
import { type User, type ReadingGroup, type Conversation } from '../types';

export interface UseSessionSyncDeps {
  currentUser: User | null;
  isAuthenticatedRef: React.RefObject<boolean>;
  isAuthenticated: boolean;
  conversations: Conversation[];
  groups: ReadingGroup[];
}

export function useSessionSync({ currentUser, isAuthenticatedRef, isAuthenticated, conversations, groups }: UseSessionSyncDeps) {
  // Synchronizers to local storage for navigation preferences and session state
  useEffect(() => {
    // À la déconnexion (currentUser === null) on supprime la clé au lieu d'y
    // écrire la chaîne "null", qui réintroduisait un état incohérent au montage.
    if (currentUser) {
      localStorage.setItem('plume_current_user', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('plume_current_user');
    }
  }, [currentUser]);

  // Stickers persistés : on fusionne ceux du serveur dans le stockage local dès
  // que le profil est charge -> ils reviennent apres une reinstallation.
  useEffect(() => {
    mergeServerStickers(currentUser?.customStickers);
  }, [currentUser?.id, (currentUser?.customStickers || []).length]);

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
    localStorage.setItem('plume_is_logged_in', isAuthenticated ? 'true' : 'false');
    // Enregistre l'appareil pour les notifications push (natif uniquement).
    if (isAuthenticated) {
      initPushNotifications().catch(() => {});
      // PWA web : abonne aux Web Push si la permission est déjà accordée.
      ensureWebPush().catch(() => {});
    }
  }, [isAuthenticated]);

  // Badge de non-lus : titre d'onglet « (N) PLUME », pastille de favicon et
  // badge d'icône de la PWA installée — synchronisés en temps réel.
  // Meme normalisation que la liste (unreadMessages) : badge du bas et filtre
  // « Non lus » restent coherents meme si un compteur arrive mal forme.
  const unreadMessagesTotal = conversations.reduce((sum, c) => sum + unreadMessages(c), 0)
    + groups.reduce((sum, g) => sum + unreadMessages(g), 0);
  useEffect(() => { setUnreadBadge(unreadMessagesTotal); }, [unreadMessagesTotal]);

  return { unreadMessagesTotal };
}

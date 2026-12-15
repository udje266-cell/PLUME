import { isAnonymousAuthorId } from '../utils/anonymousAuthor';
import React from 'react';
import type { TFunction } from 'i18next';
import { User, type AppNotification } from '../types';
import { withFollowerDelta } from '../utils/profileCounts';
import { ensureSimulatorAccounts, saveLocalUserEdit, getLocalUserEdits, sameAccount } from './userStorage';
import { enqueueAction } from '../utils/offlineQueue';
import { authHeaders } from './serverSync';

export interface UseSocialActionsDeps {
  currentUser: User | null;
  isAuthenticated: boolean;
  t: TFunction<"app", undefined>;
  setIsAuthenticated: React.Dispatch<React.SetStateAction<boolean>>;
  setCurrentUser: React.Dispatch<React.SetStateAction<User | null>>;
  allUsers: User[];
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  createLocalNotification: (notificationData: Omit<AppNotification, "id" | "createdAt" | "read">) => void;
}

export function useSocialActions({ currentUser, isAuthenticated, t, setIsAuthenticated, setCurrentUser, allUsers, setAllUsers, createLocalNotification }: UseSocialActionsDeps) {
  // Follow author handler
  // Important : le backend peut répondre 401 sur les comptes simulateurs.
  // On sauvegarde donc aussi le suivi en local, par ID utilisateur, pour que
  // Lecteur / Auteur / Administrateur gardent chacun leurs suivis après refresh.
  const handleFollowAuthor = (authorId: string) => {
    if (isAnonymousAuthorId(authorId)) return;
    if (currentUser?.id?.startsWith("user_") || authorId?.startsWith("user_")) {
      console.error("[PLUME ERROR] Un ID commence par 'user_' ou correspond à un compte de démonstration interdit.");
    }
    if (!currentUser?.id || !authorId || authorId === currentUser.id) return;

    if (isAuthenticated && localStorage.getItem('plume_is_logged_in') !== 'true') {
      alert(t('errors.followNeedsLogin'));
      setIsAuthenticated(false);
      setCurrentUser(null);
      return;
    }

    const author = allUsers.find((u) => u.id === authorId);
    if (!author) return;

    const originalCurrentUser = currentUser;
    const originalAllUsers = allUsers;

    const currentFollowing = currentUser.following || [];
    const authorFollowers = author.followers || [];

    const isCurrentlyFollowing =
      currentFollowing.includes(authorId) || authorFollowers.includes(currentUser.id);

    const nextFollowing = isCurrentlyFollowing
      ? currentFollowing.filter((id) => id !== authorId)
      : currentFollowing.includes(authorId)
        ? currentFollowing
        : [...currentFollowing, authorId];

    const nextFollowers = isCurrentlyFollowing
      ? authorFollowers.filter((id) => id !== currentUser.id)
      : authorFollowers.includes(currentUser.id)
        ? authorFollowers
        : [...authorFollowers, currentUser.id];

    const nextUser: User = {
      ...currentUser,
      following: nextFollowing,
    };

    const nextAuthor: User = {
      ...author,
      followers: nextFollowers,
      ...withFollowerDelta(author, isCurrentlyFollowing ? -1 : 1),
    };

    const nextAllUsers = ensureSimulatorAccounts(allUsers).map((u) => {
      if (u.id === nextUser.id) return nextUser;
      if (u.id === nextAuthor.id) return nextAuthor;
      return u;
    });

    setCurrentUser(nextUser);
    setAllUsers(nextAllUsers);

    // If NOT authenticated, keep it local only
    if (!isAuthenticated) {
      saveLocalUserEdit(nextUser);
      saveLocalUserEdit(nextAuthor, false);
      
      if (!isCurrentlyFollowing) {
        createLocalNotification({
          type: 'follow',
          targetUserId: authorId,
          actorId: currentUser.id,
          actorName: currentUser.username,
          actorAvatar: currentUser.avatar,
          title: t('system:notifications.followTitle'),
          message: t('system:notifications.followMessage', { name: currentUser.username }),
        });
      }
      return;
    }

    // Hors-ligne : on garde le suivi optimiste et on met l'action en file
    // (rejouée au retour du réseau) plutôt que de l'annuler.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      enqueueAction({
        method: isCurrentlyFollowing ? 'DELETE' : 'POST',
        path: `/api/users/${authorId}/follow`,
        key: `follow:${authorId}`,
      });
      return;
    }

    // Authenticated: Sync with server!
    fetch(`/api/users/${authorId}/follow`, {
      method: isCurrentlyFollowing ? 'DELETE' : 'POST',
      headers: authHeaders(),
    })
    .then(async (res) => {
      if (res.ok) {
        const data = await res.json();
        if (data.currentUser && data.targetUser) {
          // Remove local edits to avoid overriding
          const edits = getLocalUserEdits();
          delete edits[currentUser.id];
          delete edits[authorId];
          localStorage.setItem('plume_user_edits_by_id', JSON.stringify(edits));

          setCurrentUser((prev) => sameAccount(prev, data.currentUser));
          setAllUsers(prev => prev.map(u => {
            if (u.id === data.currentUser.id) return data.currentUser;
            if (u.id === data.targetUser.id) return data.targetUser;
            return u;
          }));
        }
      } else {
        let errorMsg = isCurrentlyFollowing 
          ? t('errors.unfollowFailed')
          : t('errors.followFailed');
        try {
          const errData = await res.json();
          if (errData.error) errorMsg += ` (${errData.error})`;
        } catch {}
        alert(errorMsg);

        // Revert
        setCurrentUser((prev) => sameAccount(prev, originalCurrentUser));
        setAllUsers(originalAllUsers);
      }
    })
    .catch((e) => {
      console.error('[PLUME] Erreur de suivi backend :', e);
      alert(t('errors.followNetwork'));
      // Revert
      setCurrentUser((prev) => sameAccount(prev, originalCurrentUser));
      setAllUsers(originalAllUsers);
    });
  };

  // Bloquer / débloquer un utilisateur. Met à jour currentUser.blockedUsers de
  // façon optimiste puis synchronise avec le serveur (endpoints déjà existants).
  const handleBlockUser = async (targetId: string, block: boolean) => {
    if (!currentUser?.id || !targetId || targetId === currentUser.id) return false;
    const prevUser = currentUser;
    const prevAll = allUsers;
    const currentBlocked = currentUser.blockedUsers || [];
    const nextBlocked = block
      ? (currentBlocked.includes(targetId) ? currentBlocked : [...currentBlocked, targetId])
      : currentBlocked.filter((id) => id !== targetId);
    // Bloquer rompt aussi le lien d'abonnement dans les deux sens (comme le serveur).
    const nextFollowing = block ? (currentUser.following || []).filter((id) => id !== targetId) : (currentUser.following || []);
    const nextUser: User = { ...currentUser, blockedUsers: nextBlocked, following: nextFollowing };
    setCurrentUser(nextUser);
    setAllUsers((prev) => prev.map((u) => (u.id === nextUser.id ? nextUser : u)));
    try {
      const res = await fetch(`/api/users/${targetId}/block`, {
        method: block ? 'POST' : 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok && res.status !== 204 && res.status !== 201) throw new Error(`block ${res.status}`);
      return true;
    } catch (e) {
      console.error('[PLUME] Erreur (dé)blocage :', e);
      alert(t('errors.blockFailed'));
      setCurrentUser((prev) => sameAccount(prev, prevUser));
      setAllUsers(prevAll);
      return false;
    }
  };

  return { handleFollowAuthor, handleBlockUser };
}

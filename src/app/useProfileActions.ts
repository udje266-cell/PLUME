import type { AppTab } from './types';
import React from 'react';
import type { TFunction } from 'i18next';
import { User } from '../types';
import { saveLocalUserEdit, getLocalUserEdits, sameAccount } from './userStorage';
import { authHeaders } from './serverSync';
import { type WelcomeSubmit } from '../components/WelcomeBirthdateModal';

export interface UseProfileActionsDeps {
  currentUser: User | null;
  allUsers: User[];
  setCurrentUser: React.Dispatch<React.SetStateAction<User | null>>;
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  activeTab: AppTab;
  setActiveTab: React.Dispatch<React.SetStateAction<AppTab>>;
  isAuthenticated: boolean;
  t: TFunction<"app", undefined>;
}

export function useProfileActions({ currentUser, allUsers, setCurrentUser, setAllUsers, activeTab, setActiveTab, isAuthenticated, t }: UseProfileActionsDeps) {
  // Update profile attributes (bio, preferences)
  const handleUpdateProfile = async (updatedFields: Partial<User>): Promise<boolean> => {
    if (!currentUser) return false;
    const originalCurrentUser = currentUser;
    const originalAllUsers = allUsers;

    let nextUser = { ...currentUser, ...updatedFields } as User;

    // La certification (isVerified) est calculée et persistée par le serveur
    // (rôle Auteur + accomplissements réels). On ne la devine plus côté client :
    // la réponse du PUT /api/users renvoie la valeur autoritative, appliquée plus bas.

    setCurrentUser(nextUser);
    saveLocalUserEdit(nextUser);
    setAllUsers(prev => {
      const exists = prev.some(u => u.id === currentUser!.id);
      return exists
        ? prev.map(u => u.id === currentUser!.id ? nextUser : u)
        : [...prev, nextUser];
    });

    if (updatedFields.role) {
      if (updatedFields.role === 'Lecteur' && (activeTab === 'write' || activeTab === 'admin')) {
        setActiveTab('home');
      } else if (updatedFields.role === 'Auteur' && activeTab === 'admin') {
        setActiveTab('write');
      }
    }

    if (!isAuthenticated) return true;

    // Sync profile modification to the backend server
    try {
      const res = await fetch(`/api/users/${currentUser.id}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(nextUser)
      });
      if (res.ok) {
        const syncedUser = await res.json();
        // Remove local edits to avoid stale override
        const edits = getLocalUserEdits();
        delete edits[currentUser.id];
        localStorage.setItem('plume_user_edits_by_id', JSON.stringify(edits));

        setCurrentUser((prev) => sameAccount(prev, syncedUser));
        setAllUsers(prev => prev.map(u => u.id === syncedUser.id ? syncedUser : u));
        return true;
      }
      let errorMsg = t('errors.profileUpdate');
      try {
        const errData = await res.json();
        if (errData.error) errorMsg += ` (${errData.error})`;
      } catch {}
      alert(errorMsg);
      // Revert state ET l'édition locale persistée (sinon la modif ratée
      // réapparaît au prochain chargement via mergeLocalUserEdit).
      saveLocalUserEdit(originalCurrentUser);
      setCurrentUser((prev) => sameAccount(prev, originalCurrentUser));
      setAllUsers(originalAllUsers);
      return false;
    } catch (e) {
      console.error('[PLUME] Erreur de mise à jour du profil backend :', e);
      alert(t('errors.profileSaveNetwork'));
      // Revert state ET l'édition locale persistée (sinon la modif ratée
      // réapparaît au prochain chargement via mergeLocalUserEdit).
      saveLocalUserEdit(originalCurrentUser);
      setCurrentUser((prev) => sameAccount(prev, originalCurrentUser));
      setAllUsers(originalAllUsers);
      return false;
    }
  };

  // Fin d'inscription (compte Google) : type de compte (+ date de naissance).
  // Le choix initial passe par une route dediee qui ne consomme PAS le
  // changement de role unique ; le serveur refuse si l'inscription est finie.
  const handleCompleteSignup = async ({ birthDate, role }: WelcomeSubmit) => {
    if (!currentUser) return;
    if (!role) { await handleUpdateProfile({ birthDate } as Partial<User>); return; }
    const res = await fetch('/api/auth/complete-signup', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ initialRole: role, ...(birthDate ? { birthDate } : {}) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.user) throw new Error(data?.error || t('errors.profileSaveNetwork'));
    // Purge une eventuelle edition locale perimee (signupCompleted=false) qui
    // ferait reapparaitre la fenetre au prochain chargement.
    const edits = getLocalUserEdits();
    delete edits[currentUser.id];
    localStorage.setItem('plume_user_edits_by_id', JSON.stringify(edits));
    setCurrentUser(data.user);
    localStorage.setItem('plume_current_user', JSON.stringify(data.user));
    setAllUsers(prev => prev.map(u => u.id === data.user.id ? data.user : u));
  };

  return { handleUpdateProfile, handleCompleteSignup };
}

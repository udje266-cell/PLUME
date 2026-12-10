import React from 'react';
import type { TFunction } from 'i18next';
import { authHeaders } from './serverSync';
import { type User, type Story, type Comment } from '../types';

export interface UseAdminActionsDeps {
  allUsers: User[];
  fetchOrThrow: (url: string, init: RequestInit) => Promise<Response>;
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  currentUser: User | null;
  setCurrentUser: React.Dispatch<React.SetStateAction<User | null>>;
  setStories: React.Dispatch<React.SetStateAction<Story[]>>;
  reportAuthorWriteFailure: (context: string, error: unknown, rollback: () => void) => void;
  t: TFunction<"app", undefined>;
  stories: Story[];
  comments: Comment[];
  setComments: React.Dispatch<React.SetStateAction<Comment[]>>;
  refreshCurrentUser: () => Promise<void>;
}

export function useAdminActions({ allUsers, fetchOrThrow, setAllUsers, currentUser, setCurrentUser, setStories, reportAuthorWriteFailure, t, stories, comments, setComments, refreshCurrentUser }: UseAdminActionsDeps) {
  // Admin Operations
  const handleToggleUserVerification = async (userId: string) => {
    // Le SERVEUR décide : on n'envoie que la demande (isVerified souhaité) et on
    // applique la valeur renvoyée. Les badges authorVerified des récits sont
    // dérivés côté serveur de l'auteur : plus de PUT par récit.
    const target = allUsers.find(u => u.id === userId);
    if (!target) return;
    try {
      const res = await fetchOrThrow(`/api/users/${userId}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ isVerified: !target.isVerified })
      });
      const saved = await res.json().catch(() => null);
      const verified = typeof saved?.isVerified === 'boolean' ? saved.isVerified : !target.isVerified;
      setAllUsers(prev => prev.map(u => (u.id === userId ? { ...u, isVerified: verified } : u)));
      if (currentUser?.id === userId) setCurrentUser(prev => (prev ? { ...prev, isVerified: verified } : prev));
      setStories(prev => prev.map(st => (st.authorId === userId ? { ...st, authorVerified: verified } : st)));
    } catch (e) {
      reportAuthorWriteFailure('Erreur de certification Admin backend', e, () => {});
    }
  };

  // Mise en avant (admin) d'un COMPTE.
  const handleToggleUserFeatured = async (userId: string) => {
    const target = allUsers.find((u) => u.id === userId);
    if (!target) return;
    const next = !target.featured;
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ id: userId, featured: next }),
      });
      if (!res.ok) { alert(t('admin.featureFailed')); return; }
      const updated = await res.json();
      setAllUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, featured: updated.featured } : u)));
      alert(next ? t('admin.userFeatured') : t('admin.userUnfeatured'));
    } catch { alert(t('common:networkError')); }
  };

  // Mise en avant (admin) d'un RÉCIT.
  const handleToggleStoryFeatured = async (storyId: string) => {
    const target = stories.find((s) => s.id === storyId);
    if (!target) return;
    const next = !target.featured;
    try {
      const res = await fetch(`/api/stories/${storyId}`, {
        method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ ...target, featured: next }),
      });
      if (!res.ok) { alert(t('admin.featureFailed')); return; }
      const updated = await res.json();
      setStories((prev) => prev.map((s) => (s.id === storyId ? { ...s, featured: updated.featured } : s)));
      alert(next ? t('admin.storyFeatured') : t('admin.storyUnfeatured'));
    } catch { alert(t('common:networkError')); }
  };

  const handleBanUser = async (userId: string) => {
    // Suspension RÉELLE côté serveur : bloque la connexion et dépublie les
    // récits (réversible). Sans cet appel, un compte « banni » réapparaîtrait
    // au rechargement et pourrait toujours se reconnecter.
    try {
      // Bannissement = sanction motivee, journalisee et notifiee (contestable).
      const reason = window.prompt(t('admin.banReasonPrompt')) || '';
      if (!reason.trim()) return;
      const res = await fetch(`/api/admin/members/${userId}/sanctions`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ type: 'BAN', reason }),
      });
      if (!res.ok) {
        let msg = t('admin.banFailed');
        try { const d = await res.json(); if (d.error) msg = d.error; } catch {}
        alert(msg);
        return;
      }
      // Reflète l'état serveur : compte marqué suspendu (conservé dans la liste
      // admin pour permettre la réactivation), récits dépubliés.
      setAllUsers(prev => prev.map(u => u.id === userId ? { ...u, isBanned: true } : u));
      setStories(prev => prev.filter(s => s.authorId !== userId));
      alert(t('admin.banned'));
    } catch {
      alert(t('admin.banNetwork'));
    }
  };

  const handleUnbanUser = async (userId: string) => {
    // Réactivation : lève la suspension côté serveur (login de nouveau possible).
    // Les récits restent en brouillon — à l'auteur de les republier.
    try {
      const res = await fetch(`/api/users/${userId}/ban`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ banned: false }),
      });
      if (!res.ok) {
        let msg = t('admin.unbanFailed');
        try { const d = await res.json(); if (d.error) msg = d.error; } catch {}
        alert(msg);
        return;
      }
      setAllUsers(prev => prev.map(u => u.id === userId ? { ...u, isBanned: false } : u));
      alert(t('admin.unbanned'));
    } catch {
      alert(t('admin.unbanNetwork'));
    }
  };

  const handleDeleteStory = (storyId: string) => {
    // Sauvegarde pour pouvoir ANNULER si le serveur refuse (sinon on affichait
    // « supprimé » alors que rien n'avait ete supprime cote serveur).
    const prevStories = stories;
    const prevComments = comments;
    setStories(prev => prev.filter(s => s.id !== storyId));
    setComments(prev => prev.filter(c => c.storyId !== storyId));

    // L'admin RETIRE l'histoire (masquee, reversible, l'auteur est prevenu) :
    // il ne la detruit jamais.
    const reason = window.prompt(t('admin.removeReasonPrompt')) || '';
    if (!reason.trim()) { setStories(prevStories); setComments(prevComments); return; }
    fetch(`/api/admin/content/story/${storyId}/remove`, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ reason }) })
      .then(async (res) => {
        if (res.ok || res.status === 204) { refreshCurrentUser(); return; }
        const d = await res.json().catch(() => ({}));
        setStories(prevStories);
        setComments(prevComments);
        alert(d.error || t('errors.storyDeleteFailed'));
      })
      .catch(() => {
        setStories(prevStories);
        setComments(prevComments);
        alert(t('errors.deleteFailedNetwork'));
      });
  };

  const handleDismissFlag = async (storyId: string) => {
    const story = stories.find(st => st.id === storyId);
    if (!story) return;
    const updated = { ...story, isFlagged: false, flagReason: undefined };
    try {
      await fetchOrThrow(`/api/stories/${storyId}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(updated)
      });
      setStories(prev => prev.map(st => (st.id === storyId ? { ...st, isFlagged: false, flagReason: undefined } : st)));
    } catch (e) {
      reportAuthorWriteFailure('Erreur absoudre signalement récit backend', e, () => {});
    }
  };

  const handleDismissUserFlag = async (userId: string) => {
    try {
      await fetchOrThrow(`/api/users/${userId}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ isFlagged: false, flagReason: null })
      });
      setAllUsers(prev => prev.map(u => (u.id === userId ? { ...u, isFlagged: false, flagReason: undefined } : u)));
    } catch (e) {
      reportAuthorWriteFailure('Erreur absoudre signalement compte backend', e, () => {});
    }
  };

  return { handleToggleUserVerification, handleToggleUserFeatured, handleToggleStoryFeatured, handleBanUser, handleUnbanUser, handleDeleteStory, handleDismissFlag, handleDismissUserFlag };
}

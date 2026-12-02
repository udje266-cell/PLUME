import React from 'react';
import type { TFunction } from 'i18next';
import { Comment, type User, type Story, type AppNotification } from '../types';
import { authHeaders, mutateServer } from './serverSync';
import { readLikeMap, COMMENT_LIKERS_STORAGE_KEY, mergeLikeIds, realIds, saveLikeMap } from './userStorage';
import { type UserStats } from '../utils/achievements';

export interface UseCommentActionsDeps {
  selectedStoryForReading: Story | null;
  currentUser: User | null;
  setComments: React.Dispatch<React.SetStateAction<Comment[]>>;
  isAuthenticated: boolean;
  createLocalNotification: (notificationData: Omit<AppNotification, "id" | "createdAt" | "read">) => void;
  t: TFunction<"app", undefined>;
  handleUpdateAndVerifyUserStats: (updateFn: (stats: UserStats) => void) => void;
  comments: Comment[];
}

export function useCommentActions({ selectedStoryForReading, currentUser, setComments, isAuthenticated, createLocalNotification, t, handleUpdateAndVerifyUserStats, comments }: UseCommentActionsDeps) {
  // Comments management
  const handleAddComment = (chapterId: string, content: string, paragraphIndex?: number | null) => {
    if (!selectedStoryForReading) return;

    const newComment: Comment = {
      id: `comment_${Date.now()}`,
      storyId: selectedStoryForReading.id,
      chapterId,
      userId: currentUser.id,
      username: currentUser.username,
      avatar: currentUser.avatar,
      content,
      paragraphIndex: paragraphIndex ?? null,
      date: new Date().toISOString(),
      likes: 0,
      replies: []
    };

    setComments(prev => [newComment, ...prev]);

    if (!isAuthenticated) createLocalNotification({
      type: 'comment',
      targetUserId: selectedStoryForReading.authorId,
      actorId: currentUser.id,
      actorName: currentUser.username,
      actorAvatar: currentUser.avatar,
      storyId: selectedStoryForReading.id,
      storyTitle: selectedStoryForReading.title,
      chapterId,
      commentId: newComment.id,
      title: t('system:notifications.commentTitle'),
      message: t('system:notifications.commentMessage', { name: currentUser.username, title: selectedStoryForReading.title, content: content.trim() }),
      excerpt: content.trim(),
    });

    // Sync serveur AVEC réconciliation : succès → on remplace le commentaire
    // optimiste par la version serveur (id réel, indispensable pour liker /
    // répondre / supprimer ensuite) ; échec → ROLLBACK (plus de commentaire
    // fantôme affiché alors qu'il n'existe nulle part).
    fetch('/api/comments', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(newComment)
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const serverComment = await res.json();
        if (serverComment && serverComment.id) {
          setComments(prev => prev.map(c => (c.id === newComment.id ? { ...c, ...serverComment } : c)));
        }
        // Statistique de succes incrementee APRES confirmation serveur : plus
        // de toast de trophee annule ni de +1/-1 envoyes au serveur.
        handleUpdateAndVerifyUserStats(st => { st.commentsPosted = st.commentsPosted + 1; });
      })
      .catch(e => {
        console.error('[PLUME] Erreur de création du commentaire sur le serveur :', e);
        setComments(prev => prev.filter(c => c.id !== newComment.id));
        alert(t('errors.commentFailed'));
      });
  };

  const handleLikeComment = (commentId: string) => {
    if (!currentUser) return;
    const likeMap = readLikeMap(COMMENT_LIKERS_STORAGE_KEY);
    const targetComment = comments.find((comment) => comment.id === commentId);

    if (!targetComment) return;

    const initialLikedBy = mergeLikeIds(realIds(likeMap[commentId]), realIds(targetComment.likedBy));

    const hasLiked = initialLikedBy.includes(currentUser.id);
    const nextLikedBy = hasLiked
      ? initialLikedBy.filter((id) => id !== currentUser.id)
      : [...initialLikedBy, currentUser.id];

    // On ne persiste en local que SA propre appartenance (cf. mergeWithOwnAction).
    likeMap[commentId] = hasLiked ? [] : [currentUser.id];
    saveLikeMap(COMMENT_LIKERS_STORAGE_KEY, likeMap);

    const likedCommentsKey = `plume_liked_comments_${currentUser.id}`;
    let savedLikedComments: string[] = [];
    try {
      savedLikedComments = JSON.parse(localStorage.getItem(likedCommentsKey) || '[]');
    } catch {
      savedLikedComments = [];
    }

    const nextLikedComments = hasLiked
      ? savedLikedComments.filter((id) => id !== commentId)
      : savedLikedComments.includes(commentId)
        ? savedLikedComments
        : [...savedLikedComments, commentId];

    localStorage.setItem(likedCommentsKey, JSON.stringify(nextLikedComments));

    setComments((prevComments) => {
      const nextComments = prevComments.map((comment) => {
        if (comment.id !== commentId) return comment;

        return {
          ...comment,
          likedBy: nextLikedBy,
          likes: nextLikedBy.length,
          likedByMe: !hasLiked,
        };
      });

      return nextComments;
    });

    // Tolérant au hors-ligne : rejoué au retour du réseau (clé = clike:<id>).
    // NB : la route serveur est un PUT avec { likedByMe } — l'ancien POST/DELETE
    // tombait en 404 silencieux et le like n'était JAMAIS persisté.
    mutateServer('PUT', `/api/comments/${commentId}/like`, { likedByMe: !hasLiked }, `clike:${commentId}`);
  };

  const handleAddReply = (commentId: string, content: string) => {
    const newReply = {
      id: `reply_${Date.now()}`,
      userId: currentUser.id,
      username: currentUser.username,
      avatar: currentUser.avatar,
      content,
      date: new Date().toISOString()
    };

    setComments(prev => prev.map(c => {
      if (c.id === commentId) {
        return {
          ...c,
          replies: [...c.replies, newReply]
        };
      }
      return c;
    }));

    // Sync serveur avec réconciliation (id réel) et ROLLBACK en cas d'échec.
    fetch(`/api/comments/${commentId}/replies`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(newReply)
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const serverReply = await res.json();
        if (serverReply && serverReply.id) {
          setComments(prev => prev.map(c => (c.id === commentId
            ? { ...c, replies: c.replies.map(r => (r.id === newReply.id ? { ...r, ...serverReply } : r)) }
            : c)));
        }
      })
      .catch(e => {
        console.error('[PLUME] Erreur d’ajout de la réponse sur le serveur :', e);
        setComments(prev => prev.map(c => (c.id === commentId
          ? { ...c, replies: c.replies.filter(r => r.id !== newReply.id) }
          : c)));
        alert(t('errors.replyFailed'));
      });
  };

  const handleDeleteComment = (commentId: string) => {
    // Suppression optimiste AVEC restauration si le serveur refuse : le
    // commentaire ne disparaît plus « pour de faux » (il serait revenu au
    // prochain rechargement).
    const removed = comments.find(c => c.id === commentId);
    setComments(prev => prev.filter(c => c.id !== commentId));

    fetch(`/api/comments/${commentId}`, { method: 'DELETE', headers: authHeaders() })
      .then((res) => {
        if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
      })
      .catch(e => {
        console.error('[PLUME] Erreur de suppression commentaire backend :', e);
        if (removed) setComments(prev => [removed, ...prev]);
        alert(t('errors.commentDeleteFailed'));
      });
  };

  return { handleAddComment, handleLikeComment, handleAddReply, handleDeleteComment };
}

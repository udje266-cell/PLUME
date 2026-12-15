import React from 'react';
import type { TFunction } from 'i18next';
import { Story, Chapter, type User } from '../types';
import { generateCoverDataUri } from '../utils/coverImage';
import { authHeaders } from './serverSync';
import { hasStoryContent } from '../utils/storyContent';
import { type UserStats } from '../utils/achievements';

export interface UseAuthorActionsDeps {
  t: TFunction<"app", undefined>;
  handleUpdateAndVerifyUserStats: (updateFn: (stats: UserStats) => void) => void;
  currentUser: User | null;
  setStories: React.Dispatch<React.SetStateAction<Story[]>>;
  refreshCurrentUser: () => Promise<void>;
  stories: Story[];
  selectedStoryForReading: Story | null;
  setSelectedStoryForReading: React.Dispatch<React.SetStateAction<Story | null>>;
}

export function useAuthorActions({ t, handleUpdateAndVerifyUserStats, currentUser, setStories, refreshCurrentUser, stories, selectedStoryForReading, setSelectedStoryForReading }: UseAuthorActionsDeps) {
  // Écritures auteur : une réponse HTTP en erreur (400/403/500) doit être
  // traitée comme un échec — on annule l'état optimiste et on prévient.
  const fetchOrThrow = async (url: string, init: RequestInit): Promise<Response> => {
    const res = await fetch(url, init);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  };
  const reportAuthorWriteFailure = (context: string, error: unknown, rollback: () => void) => {
    console.error(`[PLUME] ${context} :`, error);
    rollback();
    alert(t('errors.authorWriteFailed'));
  };

  const handleCreateStory = (storyData: Partial<Story>) => {
    // Increment stats for achievements
    handleUpdateAndVerifyUserStats(st => {
      st.storiesCreated = st.storiesCreated + 1;
    });

    const newStory: Story = {
      id: storyData.id || `story_${Date.now()}`,
      title: storyData.title || 'Untitled',
      description: storyData.description || '',
      authorId: currentUser.id,
      authorName: currentUser.username,
      authorAvatar: currentUser.avatar,
      authorVerified: currentUser.isVerified,
      cover: storyData.cover || generateCoverDataUri(storyData.title || 'PLUME'),
      genre: storyData.genre || 'Science-Fiction',
      genres: (Array.isArray(storyData.genres) && storyData.genres.length ? storyData.genres : (storyData.genre ? [storyData.genre] : [])),
      category: storyData.category || 'Roman',
      ambiance: storyData.ambiance || 'Mystérieux',
      format: storyData.format || 'Roman Fleuve',
      language: storyData.language || 'Français',
      isAnonymous: storyData.isAnonymous === true,
      chapters: [],
      likes: 0,
      likedBy: [],
      favoritesCount: 0,
      favoritedBy: [],
      tags: storyData.tags || [],
      status: 'Brouillon',
      publishDate: new Date().toISOString().split('T')[0],
      views: 0,
      viewedBy: [],
      reads: 0,
      rating: 0,
      isFlagged: false,
      ageRating: storyData.ageRating || 'all',
      structure: storyData.structure === 'tomes' ? 'tomes' : 'chapters',
      tomes: [],
    };

    setStories(prev => [newStory, ...prev]);

    // Send new story to the backend server. On RENVOIE la promesse : le mode
    // « tomes » attend la confirmation serveur avant d'ouvrir l'atelier (sinon
    // créer un tome dans la foulée tombait en 404, l'œuvre n'existant pas encore).
    return fetchOrThrow('/api/stories', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(newStory)
    }).then(() => { refreshCurrentUser(); }).catch(e => reportAuthorWriteFailure(
      'Erreur de création de récit sur le serveur', e,
      () => setStories(prev => prev.filter(st => st.id !== newStory.id)),
    ));
  };

  const handleUpdateStory = (storyId: string, updatedStory: Partial<Story>) => {
    const oldStory = stories.find(s => s.id === storyId);
    if (oldStory) {
      const nextStoryObj = { ...oldStory, ...updatedStory };
      setStories(prev => prev.map(s => s.id === storyId ? nextStoryObj : s));
      const wasReading = selectedStoryForReading?.id === storyId;
      if (wasReading) setSelectedStoryForReading(nextStoryObj);

      // Sync updated story to backend database
      fetchOrThrow(`/api/stories/${storyId}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(nextStoryObj)
      }).then(() => refreshCurrentUser()).catch(e => reportAuthorWriteFailure(
        'Erreur de mise à jour du récit sur le serveur', e,
        () => {
          setStories(prev => prev.map(s => s.id === storyId ? oldStory : s));
          if (wasReading) setSelectedStoryForReading(cur => (cur?.id === storyId ? oldStory : cur));
        },
      ));
    }
  };

  // Chapter integrations under stories
  const handleAddChapter = (storyId: string, chapterData: Partial<Chapter>): Chapter => {
    // Increment author stats for achievements
    const wordCount = (chapterData.content || '').split(/\s+/).filter(Boolean).length;
    handleUpdateAndVerifyUserStats(st => {
      st.chaptersPublished = st.chaptersPublished + 1;
      st.wordsWritten = st.wordsWritten + wordCount;
    });

    // Ordre croissant fiable : on se base sur le nombre de chapitres existants
    // (le serveur conserve l'id et l'ordre fournis par le client).
    const existingStory = stories.find(s => s.id === storyId);
    const nextOrder = (existingStory?.chapters?.length || 0) + 1;

    const newChapter: Chapter = {
      id: `chapter_${Date.now()}`,
      title: chapterData.title || `Chapitre ${nextOrder}`,
      content: chapterData.content || '',
      publishDate: new Date().toISOString(),
      // Le statut de publication est piloté par l'éditeur (brouillon possible),
      // plus jamais forcé à « publié ». Par défaut publié si non précisé.
      isPublished: chapterData.isPublished ?? true,
      order: chapterData.order ?? nextOrder,
      // Tome cible (créé directement DANS un tome depuis l'atelier), ou null.
      tomeId: chapterData.tomeId ?? null,
      // Compteurs à 0 (alignés sur le serveur) : un chapitre tout neuf n'a pas
      // « 1 vue / 1 lecture ».
      views: 0,
      reads: 0
    };

    setStories(prev => prev.map(s => (s.id === storyId ? { ...s, chapters: [...s.chapters, newChapter] } : s)));
    // Envoi au serveur HORS du « updater » de setState (React peut rejouer un
    // updater : l'appel partait alors deux fois → doublon / erreur 500).
    fetchOrThrow(`/api/stories/${storyId}/chapters`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(newChapter)
    }).then(() => refreshCurrentUser()).catch(e => reportAuthorWriteFailure(
      'Erreur ajout de chapitre', e,
      () => setStories(prev => prev.map(s => (s.id === storyId ? { ...s, chapters: s.chapters.filter(ch => ch.id !== newChapter.id) } : s))),
    ));

    return newChapter; // l'éditeur immersif s'en sert pour passer en mode mise à jour
  };

  const handleUpdateChapter = (storyId: string, chapterId: string, updatedChapter: Partial<Chapter>) => {
    // Calcul HORS de l'updater setState (un updater peut être rejoué : le PUT
    // partait deux fois en StrictMode), puis un seul appel serveur.
    const story = stories.find(s => s.id === storyId);
    const prevCh = story?.chapters.find(ch => ch.id === chapterId);
    if (!story || !prevCh) {
      // Chapitre pas encore visible dans ce rendu (ajouté juste avant) : fusion
      // fonctionnelle locale + envoi du patch tel quel.
      setStories(prev => prev.map(s => (s.id === storyId
        ? { ...s, chapters: s.chapters.map(c => (c.id === chapterId ? { ...c, ...updatedChapter } : c)) }
        : s)));
      fetchOrThrow(`/api/stories/${storyId}/chapters/${chapterId}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(updatedChapter)
      }).then(() => refreshCurrentUser()).catch(e => reportAuthorWriteFailure('Erreur édition chapitre', e, () => {}));
      return;
    }
    // Mise en ligne : on date tout de suite le chapitre (sinon « Publié le
    // Invalid Date » s'affiche jusqu'au prochain rechargement).
    const patch = updatedChapter.isPublished && !prevCh.isPublished && !updatedChapter.publishDate
      ? { ...updatedChapter, publishDate: new Date().toISOString().split('T')[0] }
      : updatedChapter;
    const matchChapter = { ...prevCh, ...patch };
    // Texte non chargé (liste résumé) : ne JAMAIS renvoyer le contenu vide au
    // serveur (il effacerait le chapitre) ; seul le patch fourni part.
    const body = hasStoryContent(story) || typeof patch.content === 'string' ? matchChapter : { ...matchChapter, content: undefined };
    const replaceChapter = (ch: Chapter) => setStories(prev => prev.map(s => (s.id === storyId
      ? { ...s, chapters: s.chapters.map(c => (c.id === chapterId ? ch : c)) }
      : s)));
    replaceChapter(matchChapter);
    fetchOrThrow(`/api/stories/${storyId}/chapters/${chapterId}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body)
    }).then(() => refreshCurrentUser()).catch(e => reportAuthorWriteFailure(
      'Erreur édition chapitre', e, () => replaceChapter(prevCh),
    ));
  };

  const handleDeleteChapter = (storyId: string, chapterId: string) => {
    const story = stories.find(s => s.id === storyId);
    const removed = story?.chapters.find(ch => ch.id === chapterId);
    if (!story || !removed) return;
    const removedIndex = story.chapters.findIndex(ch => ch.id === chapterId);
    setStories(prev => prev.map(s => (s.id === storyId ? { ...s, chapters: s.chapters.filter(ch => ch.id !== chapterId) } : s)));
    fetchOrThrow(`/api/stories/${storyId}/chapters/${chapterId}`, {
      method: 'DELETE',
      headers: authHeaders()
    }).then(() => refreshCurrentUser()).catch(e => reportAuthorWriteFailure(
      'Erreur d’effacement chapitre', e,
      () => setStories(prev => prev.map(s => {
        if (s.id !== storyId || s.chapters.some(ch => ch.id === chapterId)) return s;
        const chapters = [...s.chapters];
        chapters.splice(Math.min(removedIndex, chapters.length), 0, removed);
        return { ...s, chapters };
      })),
    ));
  };

  // ----- Tomes (optionnels) : gestion depuis l'atelier -----
  // Création : on attend la réponse serveur pour récupérer l'id réel du tome
  // (nécessaire pour y assigner ensuite des chapitres).
  const handleCreateTome = async (storyId: string, title: string) => {
    const clean = title.trim();
    if (!clean) return;
    try {
      const res = await fetch(`/api/stories/${storyId}/tomes`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ title: clean }),
      });
      if (!res.ok) { alert(t('errors.tomeFailed')); return; }
      const tome = await res.json();
      setStories(prev => prev.map(s => (s.id === storyId ? { ...s, tomes: [...(s.tomes || []), tome] } : s)));
    } catch {
      alert(t('errors.tomeNetwork'));
    }
  };

  // Import de chapitres depuis un document (Word/texte) : on POST SÉQUENTIELLEMENT
  // (await) pour que le serveur assigne des ordres consécutifs sans collision.
  // Importés en BROUILLON : l'auteur relit/ajuste puis publie quand il veut.
  // Renvoie le nombre de chapitres réellement créés.
  const handleImportChapters = async (
    storyId: string,
    chapters: { title: string; content: string }[],
    tomeId?: string | null,
  ): Promise<number> => {
    let created = 0;
    let words = 0;
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i];
      try {
        const res = await fetch(`/api/stories/${storyId}/chapters`, {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            title: (ch.title || '').trim() || `Chapitre importé ${i + 1}`,
            content: ch.content || '',
            isPublished: false, // brouillon : relecture avant publication
            tomeId: tomeId || null, // range directement dans le tome choisi (ou hors tome)
          }),
        });
        if (!res.ok) continue;
        const newChapter = await res.json();
        words += (ch.content || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
        setStories(prev => prev.map(s => (s.id === storyId ? { ...s, chapters: [...s.chapters, newChapter] } : s)));
        created++;
      } catch {
        /* un chapitre en échec n'interrompt pas l'import des autres */
      }
    }
    if (created > 0) {
      handleUpdateAndVerifyUserStats(st => {
        st.chaptersPublished = st.chaptersPublished + created;
        st.wordsWritten = st.wordsWritten + words;
      });
      refreshCurrentUser();
    }
    return created;
  };

  const handleRenameTome = (storyId: string, tomeId: string, title: string) => {
    const clean = title.trim();
    if (!clean) return;
    const previousTitle = stories.find(s => s.id === storyId)?.tomes?.find(tm => tm.id === tomeId)?.title;
    const setTomeTitle = (title: string) => setStories(prev => prev.map(s => (s.id === storyId
      ? { ...s, tomes: (s.tomes || []).map(tm => (tm.id === tomeId ? { ...tm, title } : tm)) }
      : s)));
    setTomeTitle(clean);
    fetchOrThrow(`/api/tomes/${tomeId}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ title: clean }),
    }).catch(e => reportAuthorWriteFailure('Erreur renommage tome', e, () => {
      if (previousTitle !== undefined) setTomeTitle(previousTitle);
    }));
  };

  // Suppression : le tome disparaît, ses chapitres redeviennent « hors tome »
  // (jamais supprimés — miroir du SetNull côté serveur).
  const handleDeleteTome = (storyId: string, tomeId: string) => {
    const snapshot = stories.find(s => s.id === storyId);
    setStories(prev => prev.map(s => {
      if (s.id !== storyId) return s;
      return {
        ...s,
        tomes: (s.tomes || []).filter(t => t.id !== tomeId),
        chapters: s.chapters.map(ch => (ch.tomeId === tomeId ? { ...ch, tomeId: null } : ch)),
      };
    }));
    fetchOrThrow(`/api/tomes/${tomeId}`, { method: 'DELETE', headers: authHeaders() })
      .catch(e => reportAuthorWriteFailure('Erreur suppression tome', e, () => {
        if (snapshot) setStories(prev => prev.map(s => (s.id === storyId ? { ...s, tomes: snapshot.tomes, chapters: snapshot.chapters } : s)));
      }));
  };

  return { fetchOrThrow, reportAuthorWriteFailure, handleCreateStory, handleUpdateStory, handleAddChapter, handleUpdateChapter, handleDeleteChapter, handleCreateTome, handleImportChapters, handleRenameTome, handleDeleteTome };
}

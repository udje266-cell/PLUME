/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { confirmDialog, promptDialog, confirmDelete } from './ui/ConfirmHost';
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Cropper from 'react-easy-crop';
import type { Area } from 'react-easy-crop';
import { 
  Plus, 
  BookOpen, 
  BarChart3, 
  Eye, 
  Check, 
  Edit, 
  Trash2, 
  FileText, 
  Sparkles, 
  ChevronRight, 
  Save, 
  Power, 
  LayoutGrid, 
  Megaphone,
  BookMarked,
  Tags,
  Compass,
  CornerDownRight,
  PenTool,
  Heart,
  Users,
  MoreVertical,
  Send,
  Clock,
  Image as ImageIcon,
  Music2,
  BookOpenCheck,
} from 'lucide-react';
import { Story, Chapter, User, Comment } from '../types';
import ScheduleChapterModal from './write/ScheduleChapterModal';
import SoundtrackEditor from './write/SoundtrackEditor';
import ImmersiveEditor from './ImmersiveEditor';
import { GENRES, CATEGORIES, AMBIANCES, FORMATS } from '../data';
import { TRANSLATION_LANGUAGES, STORY_LANGUAGE_NAMES, normalizeStoryLanguage, isTranslationLanguage } from '../utils/storyLanguage';
import LicensePicker from './license/LicensePicker';
import { DEFAULT_STORY_LICENSE, normalizeStoryLicense, type StoryLicense } from '../utils/storyLicense';
import TranslationConsentSwitch from './translation/TranslationConsentSwitch';
import AnonymousSwitch from './AnonymousSwitch';
import { uploadImageToCloudinary } from '../utils/uploadImage';
import { generateCoverDataUri } from '../utils/coverImage';
import { useAndroidBack } from '../utils/backButton';
import { authHeaders } from '../utils/auth';
import { useTranslation, Trans } from 'react-i18next';
import i18n from '../i18n';
import { formatDate, formatNumber } from '../i18n/format';
import { labelGenre, labelCategory, labelAmbiance, labelFormat, labelStatus, labelStoryLanguage } from '../i18n/taxonomy';
import { fileToHtml, splitIntoChapters, type ImportedChapter } from '../utils/importDocument';


const createImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', (error) => reject(error));
    image.src = url;
  });

/** Chapitre importe d'un seul bloc : titre = premiere ligne non vide (retiree du texte), sinon nom du fichier. */
const MAX_IMPORTED_TITLE = 120;
/** Hauteur du menu ⋮ + barre de navigation basse (px). */
const STORY_MENU_SPACE_NEEDED = 300;
const singleChapterFromHtml = (html: string, fallbackTitle: string): { title: string; content: string } => {
  try {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const root = doc.body.firstElementChild;
    const first = root ? Array.from(root.children).find((el) => (el.textContent || '').trim()) : undefined;
    const line = (first?.textContent || '').trim();
    if (first && line && line.length <= MAX_IMPORTED_TITLE) {
      first.remove();
      return { title: line, content: root!.innerHTML };
    }
  } catch {
    /* parsing impossible : on garde le nom du fichier */
  }
  return { title: fallbackTitle, content: html };
};

const getCroppedImageFile = async (
  imageSrc: string,
  pixelCrop: Area,
  fileName = 'cover.jpg'
): Promise<File> => {
  const image = await createImage(imageSrc);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');

  if (!context) {
    throw new Error(i18n.t('write:cover.cropPrepareFailed'));
  }

  canvas.width = pixelCrop.width;
  canvas.height = pixelCrop.height;

  context.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    pixelCrop.width,
    pixelCrop.height
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error(i18n.t('write:cover.cropFailed')));
        return;
      }

      resolve(new File([blob], fileName, { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.92);
  });
};

interface WriteViewProps {
  currentUser: User;
  userStories: Story[];
  onCreateStory: (storyData: Partial<Story>) => void | Promise<void>;
  onUpdateStory: (storyId: string, updatedStory: Partial<Story>) => void;
  onAddChapter: (storyId: string, chapterData: Partial<Chapter>) => Chapter | void;
  onUpdateChapter: (storyId: string, chapterId: string, updatedChapter: Partial<Chapter>) => void;
  onDeleteChapter: (storyId: string, chapterId: string) => void;
  onDeleteStory: (storyId: string) => void;
  onCreateTome: (storyId: string, title: string) => void;
  onRenameTome: (storyId: string, tomeId: string, title: string) => void;
  onDeleteTome: (storyId: string, tomeId: string) => void;
  // Charge le texte des chapitres si le récit vient de la liste résumé.
  onEnsureStoryContent?: (storyId: string) => Promise<Story | null>;
  /** Ouvre la liseuse sur ce chapitre, meme brouillon ou programme (apercu auteur). */
  onPreviewChapter?: (story: Story, chapterId: string) => void;
  onImportChapters: (storyId: string, chapters: { title: string; content: string }[], tomeId?: string | null) => Promise<number>;
  comments: Comment[];
}

type TabType = 'my-books' | 'performance-dashboard';

export default function WriteView({
  currentUser,
  userStories,
  onCreateStory,
  onUpdateStory,
  onAddChapter,
  onUpdateChapter,
  onDeleteChapter,
  onDeleteStory,
  onCreateTome,
  onRenameTome,
  onDeleteTome,
  onImportChapters,
  onEnsureStoryContent,
  onPreviewChapter,
  comments
}: WriteViewProps) {
  const { t } = useTranslation('write');
  const { t: tOst } = useTranslation('soundtrack');
  const [activeSubTab, setActiveSubTab] = useState<TabType>('my-books');
  // Chapitre dont on programme la publication (fenetre ouverte).
  const [scheduleTarget, setScheduleTarget] = useState<{ storyId: string; chapterId: string } | null>(null);
  // Fenetre OST : chapitre avec son texte (charge a la demande).
  const [soundtrackTarget, setSoundtrackTarget] = useState<{ storyId: string; chapter: Chapter } | null>(null);
  const openSoundtrack = async (story: Story, chapter: Chapter) => {
    let full: Story | null = story;
    if (story.contentLoaded === false && onEnsureStoryContent) full = await onEnsureStoryContent(story.id);
    const ch = full?.chapters.find((c) => c.id === chapter.id);
    if (ch) setSoundtrackTarget({ storyId: story.id, chapter: ch });
  };
  const [isCreatingStory, setIsCreatingStory] = useState(false);
  const [selectedStoryToEdit, setSelectedStoryToEdit] = useState<Story | null>(null);
  const [managingStoryChapters, setManagingStoryChapters] = useState<Story | null>(null);
  const [expandedMenuStoryId, setExpandedMenuStoryId] = useState<string | null>(null);
  // Menu ⋮ proche du bas de l'ecran (barre de navigation) : il s'ouvre vers le haut.
  const [storyMenuOpensUp, setStoryMenuOpensUp] = useState(false);
  const [storyToDelete, setStoryToDelete] = useState<Story | null>(null);
  
  // Create / Edit Story Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedGenres, setSelectedGenres] = useState<string[]>([GENRES[0]]);
  const toggleGenre = (g: string) => {
    setSelectedGenres(prev =>
      prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g]
    );
  };
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [ambiance, setAmbiance] = useState(AMBIANCES[0]);
  const [format, setFormat] = useState(FORMATS[0]);
  const [language, setLanguage] = useState<string>('fr');
  const [allowTranslation, setAllowTranslation] = useState(true);
  // Publication anonyme : nom et photo de l'auteur caches aux autres membres.
  const [isAnonymous, setIsAnonymous] = useState(false);
  // Droits d'auteur : « Tous droits réservés » présélectionné.
  const [license, setLicense] = useState<StoryLicense>(DEFAULT_STORY_LICENSE);
  const [tagsInput, setTagsInput] = useState('');
  const [ageRating, setAgeRating] = useState<'all' | '12' | '16' | '18'>('all');
  // Mode d'organisation choisi à la création : chapitres (simple) ou tomes.
  const [storyStructure, setStoryStructure] = useState<'chapters' | 'tomes'>('chapters');
  // Anti double-clic + attente de la confirmation serveur (mode tomes).
  const [creatingBusy, setCreatingBusy] = useState(false);
  const [coverImage, setCoverImage] = useState('');
  // Banniere large optionnelle (fond de la fiche), distincte de la couverture.
  const [bannerImage, setBannerImage] = useState('');
  // Cible du rognage en cours : couverture (2:3) ou banniere (16:9).
  const [cropTarget, setCropTarget] = useState<'cover' | 'banner'>('cover');
  const [coverImageSrc, setCoverImageSrc] = useState<string | null>(null);
  const [coverFileName, setCoverFileName] = useState('cover.jpg');
  const [coverCrop, setCoverCrop] = useState({ x: 0, y: 0 });
  const [coverZoom, setCoverZoom] = useState(1);
  const [croppedCoverPixels, setCroppedCoverPixels] = useState<Area | null>(null);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [coverUploadError, setCoverUploadError] = useState<string | null>(null);
  const [coverPickError, setCoverPickError] = useState<string | null>(null);

  // Chapter editing screen (l'éditeur immersif gère titre/contenu en interne).
  // tomeId : tome cible quand on crée un NOUVEAU chapitre directement dans un
  // tome (« + Chapitre » sous un tome). Ignoré à l'édition d'un chapitre existant.
  const [editingChapterInStory, setEditingChapterInStory] = useState<{ story: Story; chapter: Chapter | null; tomeId?: string | null; nonce: number } | null>(null);

  // Bouton retour Android : ferme la surcouche la plus haute de CETTE vue au
  // lieu de renvoyer brutalement à l'accueil (voire de quitter l'app).
  useAndroidBack(() => {
    if (editingChapterInStory) return false; // l'éditeur immersif gère son propre retour
    if (coverImageSrc) { URL.revokeObjectURL(coverImageSrc); setCoverImageSrc(null); return true; } // modal de rognage
    if (storyToDelete) { setStoryToDelete(null); return true; } // modal de suppression
    if (expandedMenuStoryId) { setExpandedMenuStoryId(null); return true; }
    if (managingStoryChapters) { setManagingStoryChapters(null); return true; }
    if (isCreatingStory || selectedStoryToEdit) {
      // On FERME sans vider le formulaire : un retour accidentel ne détruit pas
      // ce qui a été saisi (rouvrir « Créer » retrouve les champs).
      setIsCreatingStory(false);
      setSelectedStoryToEdit(null);
      return true;
    }
    return false;
  });

  // Statistiques SERVEUR par chapitre (lectures complètes via ChapterRead +
  // taux de complétion) — chargées à l'ouverture de l'onglet Statistiques.
  interface AuthorStatsChapter { id: string; title: string; order: number; opens: number; fullReads: number; starters?: number; finishers?: number; avgReadSec?: number }
  interface AuthorStatsStory { id: string; title: string; status: string; views: number; readers: number; completion: number | null; chapters: AuthorStatsChapter[] }
  const [authorStats, setAuthorStats] = useState<AuthorStatsStory[] | null>(null);
  // Saisie du titre d'un nouveau tome (atelier). Fermé par défaut : l'auteur
  // n'y touche que s'il veut structurer son œuvre en volumes.
  const [showTomeInput, setShowTomeInput] = useState(false);
  const [tomeTitleInput, setTomeTitleInput] = useState('');

  // Import d'un document déjà écrit (Word/texte) vers des chapitres.
  const importInputRef = useRef<HTMLInputElement>(null);
  const [importState, setImportState] = useState<'idle' | 'parsing' | 'saving'>('idle');
  const [importError, setImportError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<{ fileName: string; html: string; split: ImportedChapter[] } | null>(null);
  // Tome cible de l'import ('' = hors tome). Réinitialisé à chaque nouvel import.
  const [importTomeId, setImportTomeId] = useState<string>('');

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permet de ré-importer le même fichier
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { setImportError(t('import.tooLarge')); return; }
    setImportError(null);
    setImportState('parsing');
    try {
      const html = await fileToHtml(file);
      const split = splitIntoChapters(html);
      const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, 200);
      setImportTomeId('');
      setImportPreview({ fileName: baseName, html, split });
    } catch (err: any) {
      setImportError(err?.message || t('import.readFailed'));
    } finally {
      setImportState('idle');
    }
  };

  const runImport = async (chapters: { title: string; content: string }[], storyId: string) => {
    setImportState('saving');
    try {
      const n = await onImportChapters(storyId, chapters, importTomeId || null);
      setImportPreview(null);
      if (n > 0) {
        setImportError(null);
        alert(n > 1 ? t('import.doneMany', { count: n }) : t('import.doneOne'));
      } else {
        setImportError(t('import.failed'));
      }
    } finally {
      setImportState('idle');
    }
  };
  useEffect(() => {
    if (activeSubTab !== 'performance-dashboard') return;
    let cancelled = false;
    fetch('/api/me/author-stats', { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled && d && Array.isArray(d.stories)) setAuthorStats(d.stories); })
      .catch(() => { /* hors-ligne : la section serveur reste masquée */ });
    return () => { cancelled = true; };
  }, [activeSubTab]);

  const resetStoryForm = () => {
    setTitle('');
    setDescription('');
    setSelectedGenres([GENRES[0]]);
    setCategory(CATEGORIES[0]);
    setAmbiance(AMBIANCES[0]);
    setFormat(FORMATS[0]);
    setLanguage('fr');
    setAllowTranslation(true);
    setIsAnonymous(false);
    setTagsInput('');
    setAgeRating('all');
    setStoryStructure('chapters');
    setCoverImage('');
    setBannerImage('');
    setIsCreatingStory(false);
    setSelectedStoryToEdit(null);
  };

  const handleOpenEditStory = (story: Story) => {
    setSelectedStoryToEdit(story);
    setTitle(story.title);
    setDescription(story.description);
    setSelectedGenres(
      Array.isArray(story.genres) && story.genres.length
        ? story.genres
        : (story.genre ? [story.genre] : [GENRES[0]])
    );
    setCategory(story.category || CATEGORIES[0]);
    setAmbiance(story.ambiance || AMBIANCES[0]);
    setFormat(story.format || FORMATS[0]);
    setLanguage(normalizeStoryLanguage(story.language));
    setAllowTranslation(story.allowTranslation !== false);
    setIsAnonymous(story.isAnonymous === true);
    setLicense(normalizeStoryLicense(story.license));
    setTagsInput(story.tags.join(', '));
    setAgeRating(story.ageRating || 'all');
    setStoryStructure(story.structure === 'tomes' ? 'tomes' : 'chapters');
    setCoverImage(story.cover || '');
    setBannerImage(story.bannerImage || '');
    setIsCreatingStory(true);
  };


  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'cover' | 'banner' = 'cover') => {
    const file = e.target.files?.[0];
    e.target.value = '';

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setCoverUploadError(null);
      setCoverPickError(t('cover.pickImage'));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setCoverPickError(t('cover.tooLarge'));
      return;
    }

    const imagePreviewUrl = URL.createObjectURL(file);

    setCropTarget(target);
    setCoverImageSrc(imagePreviewUrl);
    setCoverPickError(null);
    setCoverFileName(file.name || 'cover.jpg');
    setCoverCrop({ x: 0, y: 0 });
    setCoverZoom(1);
    setCroppedCoverPixels(null);
  };

  const handleCancelCoverCrop = () => {
    setCoverUploadError(null);
    if (coverImageSrc) {
      URL.revokeObjectURL(coverImageSrc);
    }

    setCoverImageSrc(null);
    setCoverFileName('cover.jpg');
    setCoverCrop({ x: 0, y: 0 });
    setCoverZoom(1);
    setCroppedCoverPixels(null);
  };

  const handleConfirmCoverCrop = async () => {
    if (!coverImageSrc || !croppedCoverPixels) return;

    try {
      setIsUploadingCover(true);
      setCoverUploadError(null);

      const croppedFile = await getCroppedImageFile(
        coverImageSrc,
        croppedCoverPixels,
        coverFileName
      );

      const imageUrl = await uploadImageToCloudinary(croppedFile);
      if (cropTarget === 'banner') setBannerImage(imageUrl);
      else setCoverImage(imageUrl);
      handleCancelCoverCrop();
    } catch (error: any) {
      console.error('[PLUME] Erreur upload couverture Cloudinary:', error);
      const msg = typeof error?.message === 'string' && !/[A-Z_]{6,}|cloudinary|HTTP/i.test(error.message)
        ? error.message
        : t('cover.uploadFailed');
      setCoverUploadError(msg);
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleRemoveCover = async () => {
    if (!(await confirmDelete(t('common:confirmDelete.cover')))) return;
    setCoverImage('');
  };

  const handleCreateStorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingBusy) return; // anti double-clic (deux œuvres identiques)
    if (!title.trim() || !description.trim()) {
      alert(t('form.missingTitle'));
      return;
    }
    // Plus de genre « Science-Fiction » attribué en silence : l'auteur choisit.
    if (!selectedGenres.length) {
      alert(t('form.missingGenre'));
      return;
    }

    const tagsArray = tagsInput.split(',').map(t => t.trim()).filter(Boolean);
    const genresArray = selectedGenres.length ? selectedGenres : [GENRES[0]];
    const primaryGenre = genresArray[0];

    if (selectedStoryToEdit) {
      onUpdateStory(selectedStoryToEdit.id, {
        title,
        description,
        genre: primaryGenre,
        genres: genresArray,
        category,
        ambiance,
        format,
        language,
        allowTranslation,
        isAnonymous,
        license,
        tags: tagsArray,
        ageRating,
        // coverImage est pré-rempli avec la couverture existante : vide = retirée
        // par l'auteur → couverture générée (comme à la création).
        cover: coverImage || generateCoverDataUri(title),
        bannerImage: bannerImage || null
      });
    } else {
      // Couverture par défaut GÉNÉRÉE localement (titre + dégradé) plutôt qu'une
      // image aléatoire externe (picsum) qui pouvait ne pas charger.
      const finalCover = coverImage || generateCoverDataUri(title);
      const newStoryId = `story_${Date.now()}`;
      const newStory: Story = {
        id: newStoryId,
        title,
        description,
        authorId: currentUser.id,
        authorName: currentUser.username,
        authorAvatar: currentUser.avatar,
        authorVerified: currentUser.isVerified,
        cover: finalCover,
        bannerImage: bannerImage || null,
        genre: primaryGenre,
        genres: genresArray,
        category,
        ambiance,
        format,
        language,
        allowTranslation,
        isAnonymous,
        license,
        likes: 0,
        favoritesCount: 0,
        views: 0,
        reads: 0,
        rating: 0,
        isFlagged: false,
        chapters: [],
        ageRating,
        structure: storyStructure,
        status: 'Brouillon',
        publishDate: new Date().toISOString().split('T')[0],
        tags: tagsArray
      };

      const chosenStructure = storyStructure;
      setCreatingBusy(true);
      try {
        if (chosenStructure === 'tomes') {
          // Mode TOMES : on ATTEND la confirmation serveur avant d'ouvrir
          // l'atelier — sinon « Ajouter un tome » dans la foulée tombait en 404
          // (l'œuvre n'existait pas encore côté serveur sur connexion lente).
          await Promise.resolve(onCreateStory(newStory));
        } else {
          onCreateStory(newStory);
        }
      } catch (err: unknown) {
        // Échec serveur : le formulaire reste ouvert, on explique pourquoi.
        alert(t('form.createFailed', { reason: (err as Error)?.message || '' }));
        return;
      } finally {
        setCreatingBusy(false);
      }

      // Clean creator values so they are fresh for any future session
      setTitle('');
      setDescription('');
      setSelectedGenres([GENRES[0]]);
      setCategory(CATEGORIES[0]);
      setAmbiance(AMBIANCES[0]);
      setFormat(FORMATS[0]);
      setLanguage('fr');
    setAllowTranslation(true);
    setIsAnonymous(false);
      setTagsInput('');
      setAgeRating('all');
      setStoryStructure('chapters');
      setCoverImage('');
      setBannerImage('');
      setIsCreatingStory(false);
      setSelectedStoryToEdit(null);

      // Mode TOMES : on ouvre l'atelier pour créer le 1er tome puis écrire
      // dedans. Mode CHAPITRES : on ouvre directement l'éditeur (flux actuel).
      if (chosenStructure === 'tomes') {
        setManagingStoryChapters(newStory);
      } else {
        handleOpenChapterEditor(newStory, null);
      }
      return; // bypass automatic resetStoryForm at the end
    }

    resetStoryForm();
  };

  // Ouvre l'éditeur immersif (qui gère lui-même titre/contenu + auto-sauvegarde).
  const handleOpenChapterEditor = async (story: Story, chapterToEdit: Chapter | null, tomeId?: string | null) => {
    // L'éditeur s'initialise avec le texte : on le charge d'abord s'il manque.
    if (chapterToEdit && story.contentLoaded === false && onEnsureStoryContent) {
      const full = await onEnsureStoryContent(story.id);
      if (!full) return;
      story = full;
      chapterToEdit = full.chapters.find((c) => c.id === chapterToEdit!.id) || chapterToEdit;
    }
    setEditingChapterInStory({ story, chapter: chapterToEdit, tomeId: tomeId ?? chapterToEdit?.tomeId ?? null, nonce: Date.now() });
  };

  // Toggle book state Publié vs Brouillon
  const handleToggleStoryPublish = (story: Story) => {
    const isCurrentlyPublished = story.status === 'Publié';
    onUpdateStory(story.id, {
      status: isCurrentlyPublished ? 'Brouillon' : 'Publié'
    });
  };

  // Calculating Author Aggregated metrics
  const totalViews = userStories.reduce((acc, current) => acc + current.views, 0);
  const totalReads = userStories.reduce((acc, current) => acc + current.reads, 0);
  const totalLikes = userStories.reduce((acc, current) => acc + (current.likes || 0) + (current.chapterLikes || 0), 0);
  // Chiffres FIABLES calcules par le serveur (auteur exclu) : lecteurs uniques
  // et part des lecteurs qui vont jusqu'au bout (null : pas assez de lecteurs).
  const uniqueReaders = authorStats ? authorStats.reduce((acc, st) => acc + (st.readers || 0), 0) : null;
  const completionAll = (() => {
    if (!authorStats) return null;
    let started = 0; let finished = 0;
    for (const st of authorStats) {
      if (!st.chapters.length || st.completion === null) continue;
      started += st.chapters[0].starters || 0;
      finished += st.chapters[st.chapters.length - 1].finishers || 0;
    }
    return started >= 5 ? Math.min(100, Math.round((finished / started) * 100)) : null;
  })();
  
  // Retrieve comments specifically for this author's books
  const myBookIds = userStories.map(s => s.id);
  const authorWorkComments = comments.filter(c => myBookIds.includes(c.storyId));

  // Libellé lisible du chapitre/œuvre concerné par un commentaire (au lieu de
  // l'ID brut du chapitre).
  const commentLocationLabel = (c: Comment): string => {
    const story = userStories.find(s => s.id === c.storyId);
    if (!story) return t('location.work');
    const idx = story.chapters.findIndex(ch => ch.id === c.chapterId);
    if (idx >= 0) {
      const chTitle = story.chapters[idx].title?.trim();
      return chTitle ? t('location.chapterTitled', { n: idx + 1, title: chTitle }) : t('location.chapter', { n: idx + 1 });
    }
    return story.title;
  };

  // Auto-find latest version for live updates
  const currentStoryToManage = userStories.find(s => s.id === managingStoryChapters?.id);

  return (
    <div className="lg:max-w-none mx-auto px-[18px] sm:px-7 lg:px-10 xl:px-16 pt-2 pb-8 text-[#241A14] dark:text-[#F1E8DA]">
      {soundtrackTarget && (
        <SoundtrackEditor
          chapterContent={soundtrackTarget.chapter.content || ''}
          initial={soundtrackTarget.chapter.soundtrack}
          onClose={() => setSoundtrackTarget(null)}
          onSave={(cues) => { onUpdateChapter(soundtrackTarget.storyId, soundtrackTarget.chapter.id, { soundtrack: cues }); setSoundtrackTarget(null); }}
        />
      )}
      {scheduleTarget && (
        <ScheduleChapterModal
          onClose={() => setScheduleTarget(null)}
          onConfirm={(iso, announcement) => { onUpdateChapter(scheduleTarget.storyId, scheduleTarget.chapterId, { scheduledAt: iso, ...announcement }); setScheduleTarget(null); }}
        />
      )}
      {coverImageSrc && (
        <div className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 font-sans">
          <div className="w-full max-w-md bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[22px] shadow-[0_2px_12px_rgba(124,58,237,0.08)] overflow-hidden animate-scale-up">
            <div className="px-5 py-4 border-b border-zinc-150 dark:border-[#3A2F27]">
              <h3 className="font-serif font-black text-sm text-zinc-900 dark:text-white">
                {cropTarget === 'banner' ? t('crop.bannerTitle') : t('crop.coverTitle')}
              </h3>
              <p className="text-[10px] text-zinc-400 mt-1">
                {cropTarget === 'banner'
                  ? t('crop.bannerHint')
                  : t('crop.coverHint')}
              </p>
            </div>

            <div className="relative h-[520px] max-h-[65vh] bg-black">
              <Cropper
                image={coverImageSrc}
                crop={coverCrop}
                zoom={coverZoom}
                aspect={cropTarget === 'banner' ? 16 / 9 : 2 / 3}
                cropShape="rect"
                showGrid={true}
                onCropChange={setCoverCrop}
                onZoomChange={setCoverZoom}
                onCropComplete={(_, croppedAreaPixels) => setCroppedCoverPixels(croppedAreaPixels)}
              />
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-zinc-400">
                  {t('crop.zoom')}
                </label>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.1}
                  value={coverZoom}
                  onChange={(e) => setCoverZoom(Number(e.target.value))}
                  className="w-full accent-[#7C3AED]"
                />
              </div>

              {coverUploadError && (
                <p role="alert" className="text-[12px] font-bold text-[#C2412A] dark:text-[#FF8A6E] bg-[#FBEAE5] dark:bg-[#2A1A14] rounded-xl px-3 py-2">
                  {coverUploadError}
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleCancelCoverCrop}
                  disabled={isUploadingCover}
                  className="py-2.5 rounded-xl bg-[#EFE9F7] dark:bg-[#2A221C] text-[#5B3FA8] dark:text-[#F1E8DA] hover:bg-[#E5DCF5] dark:hover:bg-[#2A221C] text-xs font-extrabold transition disabled:opacity-50"
                >
                  {t('common:cancel')}
                </button>

                <button
                  type="button"
                  onClick={handleConfirmCoverCrop}
                  disabled={isUploadingCover}
                  className="py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] text-xs font-extrabold transition disabled:opacity-50"
                >
                  {isUploadingCover ? t('crop.sending') : coverUploadError ? t('common:retry') : t('crop.confirm')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Chapter editor overlay layout */}
      {editingChapterInStory ? (
        (() => {
          const freshStory = userStories.find((s) => s.id === editingChapterInStory.story.id) || editingChapterInStory.story;
          return (
            <ImmersiveEditor
              // Nonce : chaque « Nouveau chapitre » remonte un éditeur vierge.
              key={editingChapterInStory.chapter?.id || `new-${editingChapterInStory.nonce}`}
              story={freshStory}
              chapter={editingChapterInStory.chapter}
              fontFamily={currentUser.readingFontFamily}
              fontSize={currentUser.readingFontSize}
              onPersistNew={(data) => onAddChapter(editingChapterInStory.story.id, { ...data, tomeId: editingChapterInStory.tomeId ?? null })}
              onPersistUpdate={(chId, data) => onUpdateChapter(editingChapterInStory.story.id, chId, data)}
              onDelete={(chId) => onDeleteChapter(editingChapterInStory.story.id, chId)}
              onClose={() => setEditingChapterInStory(null)}
              onSwitchChapter={(target) => setEditingChapterInStory((prev) => ({
                story: freshStory,
                chapter: target === 'new' ? null : target,
                // Garde le tome courant pour un nouveau chapitre (mode tomes).
                tomeId: target === 'new' ? (prev?.chapter?.tomeId ?? prev?.tomeId ?? null) : (target.tomeId ?? null),
                nonce: Date.now(),
              }))}
            />
          );
        })()
      ) : isCreatingStory ? (
        /* Create or Edit Book / Story Panel overlay screen */
        <div className="bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[22px] p-5 md:p-8 max-w-2xl mx-auto shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none text-start animate-fade-in">
          <div className="border-b border-gray-100 dark:border-gray-800 pb-4 mb-6">
            <h2 className="font-serif text-[26px] font-bold leading-tight tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA] flex items-center space-x-2">
              <BookOpen className="w-5 h-5 text-[#7C3AED] dark:text-[#B9A2F1]" />
              <span>{selectedStoryToEdit ? t('form.editTitle') : t('form.createTitle')}</span>
            </h2>
            <p className="plume-hand text-[19px] leading-tight text-[#6B5A48] dark:text-[#B8A992] mt-1 -rotate-1">
              {selectedStoryToEdit ? t('form.editDesc') : t('form.createDesc')}
            </p>
          </div>

          <form onSubmit={handleCreateStorySubmit} className="space-y-4">
            <div>
              <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">{t('form.title')}</label>
              <input
                id="create-story-title"
                type="text"
                required
                placeholder={t('form.titlePlaceholder')}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-[#F1ECF8] dark:bg-[#1E1814] border-0 rounded-[22px] focus:outline-none focus:ring-2 focus:ring-[#7C3AED] dark:focus:ring-[#B9A2F1] px-4 py-2.5 text-sm "
              />
            </div>

            <div>
              <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">{t('form.synopsis')}</label>
              <textarea
                id="create-story-description"
                required
                rows={3}
                placeholder={t('form.synopsisPlaceholder')}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-[#F1ECF8] dark:bg-[#1E1814] border-0 rounded-[22px] focus:outline-none focus:ring-2 focus:ring-[#7C3AED] dark:focus:ring-[#B9A2F1] p-3 text-sm  block resize-none"
              />
            </div>

            <div className="bg-[#EFE6D6] dark:bg-[#14100D] rounded-[18px] p-4">
              <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-3">
                {t('form.cover')}
              </label>

              <div className="flex items-start gap-4">
                <div className="w-24 aspect-[2/3] rounded-[7px] overflow-hidden bg-[#EAE0CE] dark:bg-[#2A221C] border border-[#ECE7F3]/40 shrink-0">
                  {coverImage ? (
                    <img
                      src={coverImage}
                      alt={t('form.coverPreview')}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const img = e.currentTarget;
                        img.onerror = null;
                        img.src = generateCoverDataUri(title || 'PLUME');
                      }}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 text-center px-2">
                      <ImageIcon className="w-6 h-6 mb-1" />
                      <span className="text-[9px] font-bold uppercase leading-tight">{t('form.noImage')}</span>
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-2">
                  <p className="text-[10px] text-gray-400 leading-relaxed">
                    {t('form.coverHint')}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <label
                      htmlFor="story-cover-upload"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] text-xs font-extrabold cursor-pointer transition shadow-md"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      {coverImage ? t('form.changeCover') : t('form.importCover')}
                    </label>

                    <input
                      id="story-cover-upload"
                      type="file"
                      accept="image/*"
                      disabled={isUploadingCover}
                      onChange={(e) => handleCoverUpload(e, 'cover')}
                      className="hidden"
                    />

                    {coverImage && (
                      <button
                        type="button"
                        onClick={handleRemoveCover}
                        disabled={isUploadingCover}
                        className="px-3 py-2 rounded-xl bg-[#EFE9F7] dark:bg-[#2A221C] text-[#5B3FA8] dark:text-[#F1E8DA] hover:bg-[#E5DCF5] dark:hover:bg-[#2A221C] text-xs font-extrabold transition"
                      >
                        {t('form.remove')}
                      </button>
                    )}
                  </div>

                  {isUploadingCover && (
                    <p className="text-[10px] text-[#7C3AED] dark:text-[#B9A2F1] font-bold">
                      {t('form.coverUploading')}
                    </p>
                  )}
                  {coverPickError && (
                    <p role="alert" className="text-[11px] text-[#C2412A] dark:text-[#FF8A6E] font-bold">{coverPickError}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-[#EFE6D6] dark:bg-[#14100D] rounded-[18px] p-4">
              <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-3">
                {t('form.banner')}
              </label>
              <div className="w-full aspect-[16/9] rounded-[12px] overflow-hidden bg-[#EAE0CE] dark:bg-[#2A221C] border border-[#ECE7F3]/40 mb-3">
                {bannerImage ? (
                  <img src={bannerImage} alt={t('form.bannerPreview')} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 text-center px-2">
                    <ImageIcon className="w-6 h-6 mb-1" />
                    <span className="text-[9px] font-bold uppercase leading-tight">{t('form.noBanner')}</span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <label
                  htmlFor="story-banner-upload"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] text-xs font-extrabold cursor-pointer transition shadow-md"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  {bannerImage ? t('form.changeBanner') : t('form.importBanner')}
                </label>
                <input
                  id="story-banner-upload"
                  type="file"
                  accept="image/*"
                  disabled={isUploadingCover}
                  onChange={(e) => handleCoverUpload(e, 'banner')}
                  className="hidden"
                />
                {bannerImage && (
                  <button
                    type="button"
                    onClick={() => setBannerImage('')}
                    disabled={isUploadingCover}
                    className="px-3 py-2 rounded-xl bg-[#EFE9F7] dark:bg-[#2A221C] text-[#5B3FA8] dark:text-[#F1E8DA] hover:bg-[#E5DCF5] dark:hover:bg-[#2A221C] text-xs font-extrabold transition"
                  >
                    {t('form.remove')}
                  </button>
                )}
              </div>
            </div>

            {/* Selector Grid */}
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">
                  {t('form.genres')}
                  <span className="ms-2 font-normal normal-case text-gray-400">{t('form.genresHint')}</span>
                </label>
                <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-1">
                  {[...GENRES, ...selectedGenres.filter(g => !GENRES.includes(g))].map(g => {
                    const active = selectedGenres.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => toggleGenre(g)}
                        aria-pressed={active}
                        className={`px-3 min-h-[36px] rounded-full text-[12px] font-bold border transition ${
                          active
                            ? 'bg-[#7C3AED] border-[#ECE7F3] text-[#FAF8FD]'
                            : 'bg-[#EAE0CE] dark:bg-[#2A221C] border-transparent text-[#241A14] dark:text-[#F1E8DA]'
                        }`}
                      >
                        {labelGenre(g)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">{t('form.category')}</label>
                <select
                  id="create-story-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full bg-[#F1ECF8] dark:bg-[#1E1814] border-0 rounded-[22px] focus:outline-none focus:ring-2 focus:ring-[#7C3AED] dark:focus:ring-[#B9A2F1] px-3 py-2 text-xs focus:outline-none"
                >
                  {CATEGORIES.map(c => <option key={c} value={c}>{labelCategory(c)}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">{t('form.ambiance')}</label>
                <select
                  id="create-story-ambiance"
                  value={ambiance}
                  onChange={(e) => setAmbiance(e.target.value)}
                  className="w-full bg-[#F1ECF8] dark:bg-[#1E1814] border-0 rounded-[22px] focus:outline-none focus:ring-2 focus:ring-[#7C3AED] dark:focus:ring-[#B9A2F1] px-3 py-2 text-xs focus:outline-none"
                >
                  {AMBIANCES.map(a => <option key={a} value={a}>{labelAmbiance(a)}</option>)}
                </select>
              </div>

              <div className="col-span-full">
                <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">{t('form.format')}</label>
                <select
                  id="create-story-format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                  className="w-full bg-[#F1ECF8] dark:bg-[#1E1814] border-0 rounded-[22px] focus:outline-none focus:ring-2 focus:ring-[#7C3AED] dark:focus:ring-[#B9A2F1] px-3 py-2 text-xs focus:outline-none"
                >
                  {FORMATS.map(f => <option key={f} value={f}>{labelFormat(f)}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="create-story-language" className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">{t('form.language')}</label>
                <select
                  id="create-story-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full bg-[#F1ECF8] dark:bg-[#1E1814] border-0 rounded-[22px] focus:outline-none focus:ring-2 focus:ring-[#7C3AED] dark:focus:ring-[#B9A2F1] px-3 py-2 text-xs focus:outline-none animate-fade-in"
                >
                  {TRANSLATION_LANGUAGES.map(l => <option key={l} value={l}>{labelStoryLanguage(l)}</option>)}
                  {!isTranslationLanguage(language) && <option value={language}>{language}</option>}
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">{t('form.age')}</label>
                <select
                  id="create-story-age-rating"
                  value={ageRating}
                  onChange={(e) => setAgeRating(e.target.value as any)}
                  className="w-full bg-[#F1ECF8] dark:bg-[#1E1814] border-0 rounded-[22px] focus:outline-none focus:ring-2 focus:ring-[#7C3AED] dark:focus:ring-[#B9A2F1] px-3 py-2 text-xs focus:outline-none"
                >
                  <option value="all">{t('age.all')}</option>
                  <option value="12">{t('age.n', { n: 12 })}</option>
                  <option value="16">{t('age.n', { n: 16 })}</option>
                  <option value="18">{t('age.adult')}</option>
                </select>
              </div>
            </div>

            <p className="-mt-2 text-[11px] text-[#6B5A48] dark:text-[#B8A992]">{t('form.languageHint')}</p>
            <TranslationConsentSwitch checked={allowTranslation} onChange={setAllowTranslation} />
            <AnonymousSwitch checked={isAnonymous} onChange={setIsAnonymous} />
            <LicensePicker value={license} onChange={setLicense} />

            {/* MODE D'ORGANISATION : chapitres (simple) ou tomes (volumes). */}
            <div>
              <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">{t('form.structure')}</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  id="story-structure-chapters"
                  onClick={() => setStoryStructure('chapters')}
                  className={`text-start p-3 rounded-[16px] border transition ${storyStructure === 'chapters' ? 'border-[#ECE7F3] bg-[#EBE4FB] dark:border-[#EBE4FB] dark:bg-[#EBE4FB]/15' : 'border-[#CDBFAE] bg-[#FBF7EF] dark:bg-[#14100D] dark:border-[#3A2F27]'}`}
                >
                  <span className="block font-serif text-[15px] font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('form.byChapters')}</span>
                  <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992] mt-0.5 leading-snug">{t('form.byChaptersDesc')}</span>
                </button>
                <button
                  type="button"
                  id="story-structure-tomes"
                  onClick={() => setStoryStructure('tomes')}
                  className={`text-start p-3 rounded-[16px] border transition ${storyStructure === 'tomes' ? 'border-[#ECE7F3] bg-[#EBE4FB] dark:border-[#EBE4FB] dark:bg-[#EBE4FB]/15' : 'border-[#CDBFAE] bg-[#FBF7EF] dark:bg-[#14100D] dark:border-[#3A2F27]'}`}
                >
                  <span className="block font-serif text-[15px] font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('form.byTomes')}</span>
                  <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992] mt-0.5 leading-snug">{t('form.byTomesDesc')}</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">{t('form.tags')}</label>
              <input
                id="create-story-tags"
                type="text"
                placeholder={t('form.tagsPlaceholder')}
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                className="w-full bg-[#F1ECF8] dark:bg-[#1E1814] border-0 rounded-[22px] focus:outline-none focus:ring-2 focus:ring-[#7C3AED] dark:focus:ring-[#B9A2F1] px-3 py-2 text-xs focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end space-x-2 pt-4 border-t-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
              <button
                id="cancel-story-creation"
                type="button"
                onClick={resetStoryForm}
                className="px-3 min-h-[44px] shrink-0 whitespace-nowrap rounded-full text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA] underline underline-offset-4"
              >
                {t('common:cancel')}
              </button>
              <button
                id="submit-story-btn"
                type="submit"
                disabled={creatingBusy}
                className="bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] disabled:opacity-60 disabled:cursor-not-allowed rounded-full px-5 min-h-[44px] text-sm leading-tight font-extrabold transition min-w-0"
              >
                {creatingBusy ? t('form.creating') : (selectedStoryToEdit ? t('form.saveChanges') : t('form.submitCreate'))}
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* Standard Screen: Studio Dashboard switcher or inline chapter manager */
        <div className="space-y-6">
          {managingStoryChapters ? (
            /* INLINE CHAPTER MANAGER IN THE WORKSHOP */
            <div className="bg-[#FBF7EF] dark:bg-[#1E1814] rounded-[22px] p-5 sm:p-6 shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none text-start max-w-4xl mx-auto animate-fade-in space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 dark:border-[#3A2F27] pb-4">
                <div>
                  <span className="plume-hand text-[20px] leading-none text-[#9B78EA] -rotate-1 inline-block">
                    {t('workshop.title')}
                  </span>
                  <h2 className="text-[26px] font-serif font-bold tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA] mt-1">
                    {currentStoryToManage ? currentStoryToManage.title : managingStoryChapters.title}
                  </h2>
                </div>
                
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Import d'un document déjà écrit (Word/texte) — évite de retaper. */}
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".docx,.txt,text/plain"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                  <button
                    id="btn-import-document"
                    onClick={() => importInputRef.current?.click()}
                    disabled={importState !== 'idle'}
                    className="min-h-[44px] px-4 rounded-full bg-[#EFE9F7] dark:bg-[#2A221C] text-[#5B3FA8] dark:text-[#F1E8DA] hover:bg-[#E5DCF5] dark:hover:bg-[#2A221C] text-[13px] font-bold flex items-center gap-1.5 transition disabled:opacity-50"
                    title={t('import.buttonTitle')}
                  >
                    <FileText className="w-4 h-4" />
                    <span>{importState === 'parsing' ? t('import.reading') : t('import.button')}</span>
                  </button>
                  {/* « Nouveau Chapitre » direct UNIQUEMENT en mode chapitres.
                      En mode tomes, on ecrit via le bouton « Ecrire un chapitre »
                      de chaque tome (pas de chapitre hors tome). L'import, lui,
                      reste disponible dans les deux modes. */}
                  {(currentStoryToManage || managingStoryChapters).structure !== 'tomes' && (
                    <button
                      id="btn-add-chapter-directly"
                      onClick={() => handleOpenChapterEditor(currentStoryToManage || managingStoryChapters, null)}
                      className="min-h-[44px] px-4 rounded-full bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] text-[13px] font-extrabold flex items-center gap-1.5 transition duration-150"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{t('workshop.newChapter')}</span>
                    </button>
                  )}

                  <button
                    id="btn-back-to-books"
                    onClick={() => setManagingStoryChapters(null)}
                    className="min-h-[44px] px-3 rounded-full text-[#241A14] dark:text-[#F1E8DA] underline underline-offset-4 w-full sm:w-auto text-[13px] font-bold transition duration-150"
                  >
                    {t('common:back')}
                  </button>
                </div>
              </div>

              {/* Erreur d'import (format non géré, fichier illisible…). */}
              {importError && (
                <div className="rounded-xl border border-red-400/40 bg-red-50 dark:bg-red-950/20 p-3 flex items-start justify-between gap-3">
                  <p className="text-[11px] text-red-600 dark:text-red-300 font-semibold">⚠️ {importError}</p>
                  <button onClick={() => setImportError(null)} className="text-red-400 hover:text-red-600 text-sm leading-none">×</button>
                </div>
              )}

              {/* MODAL de confirmation d'import : 1 chapitre ou découpage détecté. */}
              {importPreview && (() => {
                const story = currentStoryToManage || managingStoryChapters;
                const canSplit = importPreview.split.length >= 2;
                const importingNow = importState === 'saving';
                const storyTomes = [...(story.tomes || [])].sort((a, b) => a.order - b.order);
                return createPortal(
                  <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 animate-fade-in">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => !importingNow && setImportPreview(null)} />
                    <div className="relative w-full max-w-md bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[22px] p-5 shadow-[0_2px_12px_rgba(124,58,237,0.08)] space-y-4">
                      <div>
                        <h3 className="font-serif text-[20px] font-bold tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1] flex items-center gap-2">
                          <FileText className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" /> {t('import.previewTitle', { name: importPreview.fileName })}
                        </h3>
                        <p className="text-[11px] text-gray-400 mt-1">
                          <Trans t={t} i18nKey="import.previewDesc" components={{ b: <b /> }} />
                        </p>
                      </div>

                      {/* Tome cible : présent seulement si l'œuvre a des tomes. */}
                      {storyTomes.length > 0 && (
                        <div className="space-y-1">
                          <label className="text-xs font-extrabold text-[#7C3AED] dark:text-[#B9A2F1]">{t('import.storeIn')}</label>
                          <select
                            value={importTomeId}
                            onChange={(e) => setImportTomeId(e.target.value)}
                            className="w-full h-9 bg-[#F1ECF8] dark:bg-[#1E1814] border-0 text-xs rounded-full px-2 dark:text-gray-200"
                          >
                            <option value="">{t('tomes.none')}</option>
                            {storyTomes.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                          </select>
                        </div>
                      )}

                      {canSplit && (
                        <div className="rounded-xl border border-[#D7C9F7] dark:border-[#3A2F27] bg-[#F5F2FD] dark:bg-[#7C3AED]/10 p-3">
                          <p className="text-[11px] font-bold text-[#7C3AED] dark:text-[#B9A2F1]">
                            {t('import.sections', { count: importPreview.split.length })}
                          </p>
                          <ul className="mt-1.5 space-y-0.5 max-h-28 overflow-y-auto">
                            {importPreview.split.slice(0, 8).map((c, i) => (
                              <li key={i} className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
                                {i + 1}. {c.title || t('location.chapter', { n: i + 1 })}
                              </li>
                            ))}
                            {importPreview.split.length > 8 && <li className="text-[10px] text-gray-400">…</li>}
                          </ul>
                        </div>
                      )}

                      <div className="flex flex-col gap-2">
                        {canSplit && (
                          <button
                            disabled={importingNow}
                            onClick={() => runImport(importPreview.split, story.id)}
                            className="w-full py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] text-[13px] font-extrabold transition disabled:opacity-60"
                          >
                            {importingNow ? t('import.importing') : t('import.split', { count: importPreview.split.length })}
                          </button>
                        )}
                        <button
                          disabled={importingNow}
                          onClick={() => runImport([singleChapterFromHtml(importPreview.html, importPreview.fileName)], story.id)}
                          className={`w-full py-2.5 rounded-xl text-[13px] font-extrabold transition disabled:opacity-60 ${canSplit ? 'border border-gray-200 dark:border-[#3A2F27] text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-zinc-900' : 'bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D]'}`}
                        >
                          {importingNow ? t('import.importing') : t('import.single')}
                        </button>
                        <button
                          disabled={importingNow}
                          onClick={() => setImportPreview(null)}
                          className="w-full min-h-[40px] py-1.5 text-[12px] font-bold text-[#6B5A48] dark:text-[#B8A992] hover:text-[#7C3AED] transition"
                        >
                          {t('common:cancel')}
                        </button>
                      </div>
                    </div>
                  </div>,
                  document.body,
                );
              })()}

              {/* GESTION DES TOMES : affichée seulement pour une œuvre en MODE
                  TOMES (choisi à la création). En mode chapitres, rien de tout
                  ça n'apparaît — l'atelier reste une simple liste de chapitres. */}
              {(() => {
                const story = currentStoryToManage || managingStoryChapters;
                // STRICT : la gestion des tomes n'apparait QUE pour une oeuvre en
                // mode tomes. En mode chapitres, aucune feature de tome.
                if (story.structure !== 'tomes') return null;
                const tomes = [...(story.tomes || [])].sort((a, b) => a.order - b.order);
                return (
                  <div className="rounded-[18px] bg-[#EFE6D6] dark:bg-[#14100D] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-[20px] font-bold tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1] flex items-center gap-1.5">
                          <BookMarked className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#B9A2F1]" /> {tomes.length > 0 ? t('tomes.titleCount', { count: tomes.length }) : t('tomes.title')}
                        </h3>
                        <p className="text-[10px] text-gray-400 mt-0.5">{t('tomes.hint')}</p>
                      </div>
                      {!showTomeInput && (
                        <button
                          onClick={() => { setShowTomeInput(true); setTomeTitleInput(t('tomes.defaultTitle', { n: tomes.length + 1 })); }}
                          className="min-h-[44px] px-3 rounded-full bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] text-[12px] font-extrabold flex items-center gap-1.5 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" /> {t('tomes.add')}
                        </button>
                      )}
                    </div>
                    {showTomeInput && (
                      <form
                        onSubmit={(e) => { e.preventDefault(); const t = tomeTitleInput.trim(); if (t) onCreateTome(story.id, t); setTomeTitleInput(''); setShowTomeInput(false); }}
                        className="flex items-center gap-2"
                      >
                        <input
                          autoFocus
                          value={tomeTitleInput}
                          onChange={(e) => setTomeTitleInput(e.target.value)}
                          maxLength={200}
                          placeholder={t('tomes.titlePlaceholder')}
                          className="flex-1 bg-[#F1ECF8] dark:bg-[#1E1814] border-0 text-xs rounded-full px-3 py-2 focus:outline-none focus:border-[#9B78EA] dark:text-white"
                        />
                        <button type="submit" className="min-h-[44px] px-3 rounded-full bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] text-[12px] font-extrabold">{t('tomes.create')}</button>
                        <button type="button" onClick={() => { setShowTomeInput(false); setTomeTitleInput(''); }} className="text-gray-400 hover:text-[#7C3AED] text-lg px-1 leading-none">×</button>
                      </form>
                    )}
                    {tomes.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {tomes.map((tome) => {
                          const count = story.chapters.filter((c) => c.tomeId === tome.id).length;
                          return (
                            <div key={tome.id} className="flex items-center gap-1.5 bg-[#FBF7EF] dark:bg-[#1E1814] rounded-full px-3 py-1.5">
                              <span className="text-[11px] font-bold text-gray-800 dark:text-gray-100">{tome.title}</span>
                              <span className="text-[9px] font-mono text-gray-400">{t('tomes.chapterCount', { count })}</span>
                              <button type="button" onClick={async () => { const nt = await promptDialog(t('tomes.renamePrompt'), tome.title); if (nt && nt.trim()) onRenameTome(story.id, tome.id, nt.trim()); }} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-500 hover:text-[#7C3AED]" title={t('tomes.rename')} aria-label={t('tomes.rename')}><Edit className="w-4 h-4" /></button>
                              <button type="button" onClick={async () => { if (await confirmDialog(t('tomes.deleteConfirm', { title: tome.title }), { danger: true })) onDeleteTome(story.id, tome.id); }} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-500 hover:text-red-500" title={t('common:delete')} aria-label={t('common:delete')}><Trash2 className="w-4 h-4" /></button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {((currentStoryToManage || managingStoryChapters).chapters?.length || 0) === 0 && ((currentStoryToManage || managingStoryChapters).tomes?.length || 0) === 0 && (currentStoryToManage || managingStoryChapters).structure !== 'tomes' ? (
                <div className="text-center py-16 rounded-[20px] bg-[#F6F2FB] dark:bg-[#1E1814]">
                  <BookOpen className="w-10 h-10 text-gray-300 dark:text-zinc-700 mx-auto mb-3" />
                  <h4 className="font-sans font-bold text-sm text-gray-900 dark:text-gray-200">{t('workshop.emptyTitle')}</h4>
                  <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">{t('workshop.emptyDesc')}</p>
                  <button
                    id="btn-write-first-chapter"
                    onClick={() => handleOpenChapterEditor(currentStoryToManage || managingStoryChapters, null)}
                    className="mt-4 bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] px-5 min-h-[44px] rounded-full text-sm font-extrabold transition inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t('workshop.writeFirst')}</span>
                  </button>
                </div>
              ) : (() => {
                const story = currentStoryToManage || managingStoryChapters;
                const tomes = [...(story.tomes || [])].sort((a, b) => a.order - b.order);
                // STRICT : le mode d'affichage suit la structure choisie a la
                // creation. Mode chapitres = liste plate ; mode tomes = volumes.
                const hasTomes = story.structure === 'tomes';

                // Une ligne de chapitre (numérotée globalement, comme le lecteur).
                const chapterRow = (chapter: Chapter, idx: number) => (
                  <div
                    key={chapter.id}
                    className="py-3 px-1 border-b border-[#E7E0F0] dark:border-[#3A2F27] last:border-b-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-start"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span aria-hidden="true" className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${chapter.isPublished ? "bg-[#7C3AED] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D]" : "bg-[#E5DCF5] text-[#B9A2F1] dark:bg-[#2A221C]"}`}><Check className="w-3.5 h-3.5" /></span>
                      <div className="min-w-0">
                        <h4 className="font-serif font-bold text-[15px] tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] truncate">{t('workshop.chapterTitle', { n: idx + 1, title: chapter.title })}</h4>
                        <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] mt-0.5">
                          {chapter.isPublished
                            ? (story.status === 'Publié'
                              ? (chapter.publishDate && !Number.isNaN(Date.parse(chapter.publishDate))
                                ? t('chapterStatus.publishedOn', { date: formatDate(chapter.publishDate), views: formatNumber(chapter.views || 0) })
                                : t('chapterStatus.publishedToday', { views: formatNumber(chapter.views || 0) }))
                              : t('chapterStatus.ready'))
                            : chapter.scheduledAt && Date.parse(chapter.scheduledAt) > Date.now()
                              ? t('chapterStatus.scheduledFor', { date: new Date(chapter.scheduledAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) })
                                + (chapter.announced ? ` · ${t('chapterStatus.announcedBadge')}` : '')
                              : t('chapterStatus.draft')}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0 max-w-full">
                      {hasTomes && (
                        <select
                          value={chapter.tomeId || ''}
                          onChange={(e) => onUpdateChapter(story.id, chapter.id, { tomeId: e.target.value || null })}
                          title={t('tomes.moveChapter')}
                          className="h-8 bg-[#F1ECF8] dark:bg-[#1E1814] border-0 text-[10px] rounded-full px-1.5 dark:text-gray-200 max-w-[120px]"
                        >
                          <option value="">{t('tomes.none')}</option>
                          {tomes.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                        </select>
                      )}
                      {onPreviewChapter && (
                        <button
                          type="button"
                          id={`btn-preview-chapter-${chapter.id}`}
                          onClick={() => onPreviewChapter(story, chapter.id)}
                          title={t('preview.read')}
                          aria-label={t('preview.read')}
                          className="min-h-[44px] min-w-[44px] px-3 rounded-full bg-[#EFE9F7] dark:bg-[#2A221C] text-[#5B3FA8] dark:text-[#F1E8DA] text-[12px] font-bold flex items-center justify-center gap-1.5"
                        >
                          <BookOpenCheck className="w-3.5 h-3.5" aria-hidden />
                        </button>
                      )}
                      <button
                        type="button"
                        id={`btn-soundtrack-chapter-${chapter.id}`}
                        onClick={() => { void openSoundtrack(story, chapter); }}
                        title={tOst('editor.title')}
                        aria-label={tOst('editor.title')}
                        className={`shrink-0 min-h-[44px] min-w-[44px] px-3 rounded-full text-[12px] font-bold flex items-center justify-center gap-1.5 ${chapter.soundtrack?.length ? 'bg-[#7C3AED] text-white' : 'bg-[#EFE9F7] dark:bg-[#2A221C] text-[#5B3FA8] dark:text-[#F1E8DA]'}`}
                      >
                        <Music2 className="w-3.5 h-3.5" aria-hidden />
                        {chapter.soundtrack?.length ? <span>{chapter.soundtrack.length}</span> : null}
                      </button>
                      {/* Mettre en ligne un chapitre BROUILLON d'une œuvre déjà
                          publiée : le rend visible aux lecteurs et notifie les
                          abonnés. Publier / dépublier au besoin. */}
                      {!chapter.isPublished && (
                        chapter.scheduledAt && Date.parse(chapter.scheduledAt) > Date.now() ? (
                          <button
                            type="button"
                            onClick={async () => { if (await confirmDialog(t('chapterStatus.cancelScheduleConfirm'))) onUpdateChapter(story.id, chapter.id, { scheduledAt: null }); }}
                            title={t('chapterStatus.cancelSchedule')}
                            className="shrink-0 whitespace-nowrap min-h-[44px] px-3 rounded-full bg-[#FFF3CC] text-[#6B4A06] text-[12px] font-bold flex items-center gap-1.5"
                          >
                            <Clock className="w-3.5 h-3.5" aria-hidden /><span>{t('chapterStatus.cancelSchedule')}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            id={`btn-schedule-chapter-${chapter.id}`}
                            onClick={() => setScheduleTarget({ storyId: story.id, chapterId: chapter.id })}
                            title={t('chapterStatus.schedule')}
                            aria-label={t('chapterStatus.schedule')}
                            className="shrink-0 whitespace-nowrap min-h-[44px] min-w-[44px] px-3 rounded-full bg-[#EFE9F7] dark:bg-[#2A221C] text-[#5B3FA8] dark:text-[#F1E8DA] text-[12px] font-bold flex items-center justify-center gap-1.5"
                          >
                            <Clock className="w-3.5 h-3.5" aria-hidden />
                          </button>
                        )
                      )}
                      {!chapter.isPublished ? (
                        <button
                          id={`btn-publish-chapter-${chapter.id}`}
                          onClick={async () => {
                            if (await confirmDialog(story.status === 'Publié'
                              ? t('chapterStatus.publishConfirm')
                              : t('chapterStatus.publishConfirmDraftStory'))) {
                              onUpdateChapter(story.id, chapter.id, { isPublished: true });
                            }
                          }}
                          className="shrink-0 whitespace-nowrap min-h-[44px] px-3 rounded-full bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] text-[12px] font-bold transition flex items-center gap-1.5"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{t('chapterStatus.publish')}</span>
                        </button>
                      ) : (
                        <button
                          onClick={async () => { if (await confirmDialog(t('chapterStatus.unpublishConfirm'))) onUpdateChapter(story.id, chapter.id, { isPublished: false }); }}
                          title={t('chapterStatus.unpublish')}
                          className="shrink-0 whitespace-nowrap min-h-[44px] px-3 rounded-full bg-[#EBE4FB] text-[#241A14] text-[12px] font-extrabold transition"
                        >
                          {story.status === 'Publié' ? t('chapterStatus.online') : t('chapterStatus.readyShort')}
                        </button>
                      )}
                      <button
                        id={`btn-edit-chapter-${chapter.id}`}
                        onClick={() => handleOpenChapterEditor(story, chapter)}
                        className="shrink-0 whitespace-nowrap min-h-[44px] px-3 rounded-full bg-[#EFE9F7] dark:bg-[#2A221C] text-[#5B3FA8] dark:text-[#F1E8DA] hover:bg-[#E5DCF5] dark:hover:bg-[#2A221C] text-[12px] font-bold transition flex items-center gap-1.5"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        <span>{t('workshop.edit')}</span>
                      </button>
                      <ChevronRight aria-hidden="true" className="hidden sm:block w-4 h-4 text-[#B8A9CF]" />
                    </div>
                  </div>
                );

                // Sans tome : liste plate, strictement identique à avant.
                if (!hasTomes) {
                  return (
                    <div className="space-y-3">
                      <h3 className="font-serif text-[20px] font-bold tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1]">
                        {t('workshop.writtenChapters', { count: story.chapters.length })}
                      </h3>
                      <div className="rounded-[20px] bg-[#F6F2FB] dark:bg-[#1E1814] px-4 py-1">
                        {story.chapters.map((chapter, idx) => chapterRow(chapter, idx))}
                      </div>
                    </div>
                  );
                }

                // Mode tomes mais AUCUN tome encore : on invite à créer le premier.
                if (tomes.length === 0) {
                  return (
                    <div className="text-center py-10 rounded-[20px] bg-[#F6F2FB] dark:bg-[#1E1814]">
                      <BookMarked className="w-9 h-9 text-[#9B78EA] dark:text-[#B9A2F1] mx-auto mb-2" />
                      <h4 className="font-sans font-bold text-sm text-gray-900 dark:text-gray-200">{t('tomes.emptyTitle')}</h4>
                      <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">{t('tomes.emptyDesc')}</p>
                    </div>
                  );
                }

                // Avec tomes : chaque tome (dans l'ordre, MÊME vide) est un
                // conteneur où l'on écrit directement, puis « Hors tome ».
                const groups: { id: string | null; title: string }[] = [
                  ...tomes.map((t) => ({ id: t.id as string | null, title: t.title })),
                  { id: null, title: t('tomes.none') },
                ];
                return (
                  <div className="space-y-5">
                    {groups.map((g) => {
                      const items = story.chapters
                        .map((c, i) => ({ c, i }))
                        .filter(({ c }) => (c.tomeId || null) === g.id);
                      const isTome = g.id !== null;
                      // « Hors tome » vide : on ne l'affiche pas (bruit inutile).
                      // Un tome vide, lui, s'affiche avec une invite à écrire.
                      if (items.length === 0 && !isTome) return null;
                      return (
                        <div key={g.id || 'none'} className="space-y-2 rounded-[20px] p-3 bg-[#F6F2FB] dark:bg-[#1E1814]">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-serif text-[20px] font-bold tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1] truncate">
                              {g.title} ({items.length})
                            </h3>
                            {isTome && (
                              <button
                                onClick={() => handleOpenChapterEditor(story, null, g.id)}
                                className="min-h-[44px] px-3 rounded-full bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] text-[12px] font-extrabold flex items-center gap-1 shrink-0 transition"
                                title={t('tomes.writeIn', { title: g.title })}
                              >
                                <Plus className="w-3 h-3" /> {t('tomes.writeChapter')}
                              </button>
                            )}
                          </div>
                          {items.length === 0 ? (
                            <p className="text-[10.5px] text-gray-400 italic py-2 px-1">
                              {t('tomes.empty')}
                            </p>
                          ) : (
                            <div className="rounded-[16px] bg-[#FAF8FD] dark:bg-[#14100D] px-3 py-1">
                              {items.map(({ c, i }) => chapterRow(c, i))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          ) : (
            /* STANDARD MASTER VIEWS WITH GRILLS & ALIGNEMENTS */
            <div className="space-y-6">
              {/* EN-TÊTE — même langage que Bibliothèque / Messages */}
              <header className="text-start">
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <h1 className="font-serif text-[clamp(30px,8vw,46px)] font-bold leading-[1.02] tracking-[-0.035em] text-[#241A14] dark:text-[#F1E8DA]"><Trans t={t} i18nKey="header.title" components={{ em: <em className="italic text-[#7C3AED] dark:text-[#B9A2F1]" /> }} /></h1>
                    <p className="plume-hand mt-1 text-[22px] leading-none text-[#9B78EA] -rotate-1">{t('header.subtitle')}</p>
                  </div>
                  <button
                    id="add-story-studio-btn"
                    onClick={() => {
                      setSelectedStoryToEdit(null);
                      setIsCreatingStory(true);
                    }}
                    aria-label={t('header.newStory')}
                    title={t('header.newStory')}
                    className="h-12 w-12 shrink-0 rounded-full bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] flex items-center justify-center transition"
                  >
                    <Plus className="w-6 h-6" />
                  </button>
                </div>

                {/* Onglets en pastilles, comme les états de lecture de la Bibliothèque */}
                <div role="tablist" aria-label={t('header.tabs')} className="mt-4 grid grid-cols-2 gap-2">
                  {([
                    { id: 'my-books', btn: 'studio-tab-books', label: t('tabs.books'), count: userStories.length },
                    { id: 'performance-dashboard', btn: 'studio-tab-stats', label: t('tabs.stats'), count: null },
                  ] as const).map((t) => (
                    <button
                      key={t.id}
                      id={t.btn}
                      role="tab"
                      aria-selected={activeSubTab === t.id}
                      onClick={() => setActiveSubTab(t.id)}
                      className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-2 py-2.5 text-[13px] font-bold transition ${activeSubTab === t.id ? 'bg-[#7C3AED] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D]' : 'bg-[#EAE0CE] text-[#241A14] hover:bg-[#E2D6C0] dark:bg-[#1E1814] dark:text-[#F1E8DA]'}`}
                    >
                      {t.label}
                      {t.count !== null && <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${activeSubTab === t.id ? 'bg-[#EBE4FB] text-[#241A14]' : 'bg-[#FBF7EF] dark:bg-[#3A2F27]'}`}>{t.count}</span>}
                    </button>
                  ))}
                </div>
              </header>

              {/* ROUTER INNER BODY */}
              {activeSubTab === 'performance-dashboard' ? (
                /* STATS VIEW */
                <div className="space-y-6 animate-fade-in text-start">
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                    
                    {/* Global Reads */}
                    <div className="rounded-[20px] bg-[#F6F2FB] dark:bg-[#1E1814] p-4 flex flex-col justify-between min-h-[110px]">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992]">{t('stats.reads')}</span>
                        <Eye className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />
                      </div>
                      <div>
                        <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">{formatNumber(totalReads)}</p>
                        <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] mt-1.5">{t('stats.readsDesc')}</p>
                      </div>
                    </div>
 
                    {/* Lecteurs uniques */}
                    <div className="rounded-[20px] bg-[#F6F2FB] dark:bg-[#1E1814] p-4 flex flex-col justify-between min-h-[110px]">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992]">{t('stats.uniqueReaders')}</span>
                        <Compass className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />
                      </div>
                      <div>
                        <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">{uniqueReaders === null ? '…' : formatNumber(uniqueReaders)}</p>
                        <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] mt-1.5">{t('stats.uniqueReadersDesc')}</p>
                      </div>
                    </div>

                    {/* Taux de complétion */}
                    <div className="rounded-[20px] bg-[#F6F2FB] dark:bg-[#1E1814] p-4 flex flex-col justify-between min-h-[110px]">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992]">{t('stats.completion')}</span>
                      </div>
                      <div>
                        <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">{completionAll === null ? '—' : formatNumber(completionAll / 100, { style: 'percent' })}</p>
                        <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] mt-1.5">{completionAll === null ? t('stats.notEnough') : t('stats.completionDesc')}</p>
                      </div>
                    </div>

                    {/* Vues de fiche */}
                    <div className="rounded-[20px] bg-[#F6F2FB] dark:bg-[#1E1814] p-4 flex flex-col justify-between min-h-[110px]">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992]">{t('stats.views')}</span>
                        <Eye className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />
                      </div>
                      <div>
                        <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">{formatNumber(totalViews)}</p>
                        <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] mt-1.5">{t('stats.viewsDesc')}</p>
                      </div>
                    </div>

                    {/* Favoris */}
                    <div className="rounded-[20px] bg-[#F6F2FB] dark:bg-[#1E1814] p-4 flex flex-col justify-between min-h-[110px]">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992]">{t('stats.favorites')}</span>
                        <BookMarked className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />
                      </div>
                      <div>
                        <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">
                          {formatNumber(userStories.reduce((acc, st) => acc + (st.favoritesCount || 0), 0))}
                        </p>
                        <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] mt-1.5">{t('stats.favoritesDesc')}</p>
                      </div>
                    </div>

                    {/* Commentaires */}
                    <div className="rounded-[20px] bg-[#F6F2FB] dark:bg-[#1E1814] p-4 flex flex-col justify-between min-h-[110px]">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992]">{t('stats.comments')}</span>
                        <FileText className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />
                      </div>
                      <div>
                        <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">{authorWorkComments.length}</p>
                        <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] mt-1.5">{t('stats.commentsDesc')}</p>
                      </div>
                    </div>

                    {/* Croissance Abonnés */}
                    <div className="rounded-[20px] bg-[#F6F2FB] dark:bg-[#1E1814] p-4 flex flex-col justify-between min-h-[110px]">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992]">{t('stats.followers')}</span>
                        <Users className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />
                      </div>
                      <div>
                        <p className="font-serif text-[34px] font-bold leading-none tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">
                          {currentUser.followers?.length || 0}
                        </p>
                        <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] mt-1.5">{t('stats.followersDesc')}</p>
                      </div>
                    </div>

                  </div>

                  {/* PARCOURS DE LECTURE PAR CHAPITRE : la donnée que les
                      compteurs bruts ne donnent jamais — OÙ les lecteurs
                      décrochent (lectures COMPLÈTES par chapitre). */}
                  {authorStats && authorStats.some((s) => s.chapters.length > 0) && (
                    <div className="rounded-[22px] bg-[#F6F2FB] dark:bg-[#1E1814] p-4 sm:p-6 space-y-6">
                      <div>
                        <h3 className="font-serif text-[20px] font-bold tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1]">{t('funnel.title')}</h3>
                        <p className="text-[10px] text-gray-400 mt-1">
                          <Trans t={t} i18nKey="funnel.desc" components={{ b: <span className="font-bold" /> }} />
                        </p>
                      </div>
                      {authorStats.filter((s) => s.chapters.length > 0).map((s) => {
                        // Base de la barre : lecteurs qui COMMENCENT le chapitre
                        // (télémétrie) si dispo, sinon les lectures complètes.
                        const hasTelemetry = s.chapters.some((c) => (c.starters || 0) > 0);
                        const base = (c: AuthorStatsChapter) => hasTelemetry ? (c.starters || 0) : c.fullReads;
                        const maxReads = Math.max(1, ...s.chapters.map(base));
                        // Point de décrochage : plus forte chute de lecteurs entre
                        // deux chapitres consécutifs (seulement si assez de monde).
                        let dropIndex = -1; let worstDrop = 0;
                        if (hasTelemetry) {
                          for (let i = 1; i < s.chapters.length; i++) {
                            const prev = s.chapters[i - 1].starters || 0;
                            const cur = s.chapters[i].starters || 0;
                            if (prev >= 3) {
                              const drop = (prev - cur) / prev;
                              if (drop > worstDrop && drop >= 0.25) { worstDrop = drop; dropIndex = i; }
                            }
                          }
                        }
                        const fmtSec = (sec: number) => sec >= 60 ? t('funnel.minutes', { n: Math.round(sec / 60) }) : t('funnel.seconds', { n: sec });
                        return (
                          <div key={s.id} className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-serif text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">{s.title}</span>
                              <span className="text-[9px] text-gray-400 whitespace-nowrap">
                                {s.completion === null
                                  ? t('funnel.summaryNoRate', { readers: formatNumber(s.readers) })
                                  : t('funnel.summary', { readers: formatNumber(s.readers), completion: s.completion })}
                              </span>
                            </div>
                            <div className="space-y-1">
                              {s.chapters.map((c, i) => {
                                const starters = c.starters || 0;
                                const finishers = c.finishers || 0;
                                const chCompletion = starters > 0 ? Math.round((finishers / starters) * 100) : null;
                                const isDrop = i === dropIndex;
                                return (
                                  <div key={c.id} className="flex flex-wrap items-center gap-x-2 gap-y-1" title={c.title}>
                                    <span className="w-10 text-[9px] text-gray-400 text-end shrink-0">{t('funnel.ch', { n: i + 1 })}</span>
                                    <div className="flex-1 min-w-[48px] h-2.5 bg-[#EFE6D6] dark:bg-[#2A221C] border border-[#ECE7F3]/20 rounded-full overflow-hidden relative">
                                      <div className={`h-full rounded-full transition-all ${isDrop ? 'bg-[#9B78EA]' : 'bg-[#7C3AED] dark:bg-[#B9A2F1]'}`} style={{ width: `${(base(c) / maxReads) * 100}%` }} />
                                    </div>
                                    <span className="min-w-[4.5rem] text-[9px] text-[#6B5A48] dark:text-[#B8A992] shrink-0 text-end whitespace-nowrap tabular-nums">
                                      {hasTelemetry
                                        ? <>{starters}→{finishers}{chCompletion !== null ? ` · ${chCompletion}%` : ''}</>
                                        : <>{t('funnel.fullReads', { count: formatNumber(c.fullReads) })}</>}
                                    </span>
                                    {hasTelemetry && (c.avgReadSec || 0) > 0 && (
                                      <span className="w-12 text-[9px] text-gray-400 shrink-0 text-end">{fmtSec(c.avgReadSec || 0)}</span>
                                    )}
                                    {isDrop && (
                                      <div className="basis-full ps-12">
                                        <span className="inline-block text-[10px] font-extrabold text-[#241A14] bg-[#D7C9F7] rounded px-1.5 py-0.5">{t('funnel.drop')}</span>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                      <p className="text-[9px] text-gray-400 italic">
                        <Trans t={t} i18nKey="funnel.legend" components={{ b: <span className="text-[#9B78EA] font-bold" /> }} />
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Visual bar completion */}
                    <div className="lg:col-span-7 rounded-[22px] bg-[#F6F2FB] dark:bg-[#1E1814] p-4 sm:p-6">
                      <h3 className="font-serif text-[20px] font-bold tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1] mb-4">{t('resonance.title')}</h3>
                      
                      {userStories.length === 0 ? (
                        <div className="text-center py-12 text-xs text-gray-400">{t('resonance.empty')}</div>
                      ) : (
                        <div className="space-y-6">
                          {userStories.map((st) => {
                            const score = totalReads > 0 ? (st.reads / totalReads) * 100 : 0;
                            return (
                              <div key={st.id} className="space-y-1.5">
                                <div className="flex justify-between text-xs font-semibold">
                                  <span className="font-serif text-sm text-zinc-900 dark:text-zinc-100">{st.title}</span>
                                  <span className="text-[#7C3AED] dark:text-[#B9A2F1] font-semibold">{t('resonance.reads', { count: formatNumber(st.reads) })}</span>
                                </div>
                                <div className="w-full bg-[#EFE6D6] dark:bg-[#2A221C] border border-[#ECE7F3]/20 h-3 rounded-full overflow-hidden">
                                  <div 
                                    className="bg-[#EBE4FB] border-e-[1.5px] border-[#ECE7F3] h-full rounded-full transition-all"
                                    style={{ width: `${Math.max(score, 4)}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Micro comments dashboard */}
                    <div className="lg:col-span-5 rounded-[22px] bg-[#F6F2FB] dark:bg-[#1E1814] p-4 sm:p-6">
                      <h3 className="font-serif text-[20px] font-bold tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1] mb-4">{t('feedback.title', { count: authorWorkComments.length })}</h3>
                      
                      <div className="space-y-3 max-h-72 overflow-y-auto pe-2">
                        {authorWorkComments.length === 0 ? (
                          <div className="text-center py-12 text-xs text-gray-400">{t('feedback.empty')}</div>
                        ) : (
                          authorWorkComments.map(c => (
                            <div key={c.id} className="p-3 bg-[#FAF8FD] dark:bg-[#14100D] rounded-[14px] text-xs">
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-bold text-gray-800 dark:text-gray-200">{c.username}</span>
                                <span className="text-[9px] text-zinc-400">{formatDate(c.date)}</span>
                              </div>
                              <p className="text-gray-600 dark:text-gray-400 italic">"{c.content}"</p>
                              <div className="mt-2 text-[10px] text-[#7C3AED] dark:text-[#B9A2F1] flex items-center space-x-1 font-bold">
                                <CornerDownRight className="rtl:rotate-180 w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{commentLocationLabel(c)}</span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* MANUSCRIPTS VIEW WITH 60% VISUAL COVER RENDER */
                <div className="space-y-6">
                  {userStories.length === 0 ? (
                    <div className="text-center py-12 rounded-[22px] bg-[#F6F2FB] dark:bg-[#1E1814] flex flex-col items-center justify-center px-6">
                      <div className="w-12 h-12 rounded-full bg-[#EBE4FB] dark:bg-[#7C3AED]/20 flex items-center justify-center text-[#7C3AED] dark:text-[#B9A2F1] mb-3 animate-pulse">
                        <BookOpen className="w-6 h-6 hover:scale-105 transition" />
                      </div>
                      <h3 className="font-serif text-lg font-semibold text-zinc-950 dark:text-white mb-1">{t('empty.title')}</h3>
                      <p className="text-xs text-gray-400 max-w-xs mb-4 leading-relaxed text-center">{t('empty.desc')}</p>
                      
                      <button
                        id="add-first-book-studio"
                        onClick={() => {
                          setSelectedStoryToEdit(null);
                          setIsCreatingStory(true);
                        }}
                        className="bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] rounded-full px-5 min-h-[44px] text-sm font-extrabold transition duration-200"
                      >
                        {t('empty.cta')}
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 text-start">
                      {userStories.map((story) => {
                        const isSelected = selectedStoryToEdit?.id === story.id;
                        return (
                          <div 
                            key={story.id} 
                            className={`rounded-[20px] p-3 sm:p-4 flex gap-3 sm:gap-4 bg-[#F6F2FB] dark:bg-[#1E1814] shadow-[0_1px_8px_rgba(124,58,237,0.05)] transition-all duration-200 ${
                              isSelected ? 'ring-2 ring-[#7C3AED]' : ''
                            }`}
                          >
                            {/* LARGE EMBEDDED COVER COMPOSITION (approx. 60% relative size in layout card) */}
                            <div className="w-[104px] sm:w-32 aspect-[0.66] self-start rounded-[12px] overflow-hidden bg-[#EAE0CE] dark:bg-[#2A221C] flex-shrink-0 relative">
                              <img
                                src={story.cover}
                                alt={story.title}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  const img = e.currentTarget;
                                  img.onerror = null;
                                  img.src = generateCoverDataUri(story.title);
                                }}
                              />
                              <div className="absolute top-1.5 start-1.5">
                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border border-[#ECE7F3] ${
                                  story.status === 'Publié' 
                                    ? 'bg-[#EBE4FB] text-[#241A14]' 
                                    : 'bg-[#9B78EA] text-[#241A14]'
                                }`}>
                                  {labelStatus(story.status)}
                                </span>
                              </div>
                              <div className="absolute bottom-2 end-2">
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold bg-[#241A14] text-[#FAF8FD] whitespace-nowrap">
                                  {!story.ageRating || story.ageRating === 'all' ? t('age.all') : `${story.ageRating}+`}
                                </span>
                              </div>
                            </div>

                            {/* INFORMATION BODY AND MODULAR BOTTONS (approx. 40% metadata visual area) */}
                            <div className="flex-1 flex flex-col justify-between min-w-0">
                              <div className="space-y-1">
                                <div className="flex items-start justify-between gap-1">
                                  <span className="text-[12px] leading-none text-[#8A7FA0] dark:text-[#B8A992] block truncate pt-2">
                                    {labelGenre(story.genre)}
                                  </span>
                                  
                                  {/* Three-dot options menu */}
                                  <div className="relative shrink-0">
                                    <button
                                      id={`story-options-${story.id}`}
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        setStoryMenuOpensUp(window.innerHeight - rect.bottom < STORY_MENU_SPACE_NEEDED);
                                        setExpandedMenuStoryId(expandedMenuStoryId === story.id ? null : story.id);
                                      }}
                                      className="min-h-[44px] min-w-[44px] flex items-center justify-center -me-2 -mt-2 text-[#6B5A48] hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] transition rounded-lg hover:bg-gray-100 dark:hover:bg-zinc-800/65 cursor-pointer"
                                      title={t('menu.options')}
                                    >
                                      <MoreVertical className="w-4 h-4" />
                                    </button>
                                    
                                    {expandedMenuStoryId === story.id && (
                                      <>
                                        <div 
                                          className="fixed inset-0 z-30" 
                                          onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setExpandedMenuStoryId(null);
                                          }} 
                                        />
                                        <div 
                                          className={`absolute end-0 ${storyMenuOpensUp ? 'bottom-10' : 'top-10'} w-48 bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[16px] shadow-[0_2px_12px_rgba(124,58,237,0.08)] py-1 z-40 animate-fade-in text-start font-sans`}
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setExpandedMenuStoryId(null);
                                              handleOpenEditStory(story);
                                            }}
                                            className="w-full px-3.5 min-h-[44px] text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#EFE6D6] dark:hover:bg-[#2A221C] transition flex items-center gap-2 cursor-pointer"
                                          >
                                            <Edit className="w-3.5 h-3.5 text-zinc-400" />
                                            <span>{t('menu.edit')}</span>
                                          </button>
                                          
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setExpandedMenuStoryId(null);
                                              setManagingStoryChapters(story);
                                            }}
                                            className="w-full px-3.5 min-h-[44px] text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#EFE6D6] dark:hover:bg-[#2A221C] transition flex items-center gap-2 cursor-pointer"
                                          >
                                            <FileText className="w-3.5 h-3.5 text-zinc-400" />
                                            <span>{t('menu.continue')}</span>
                                          </button>
                                          
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setExpandedMenuStoryId(null);
                                              handleToggleStoryPublish(story);
                                            }}
                                            className="w-full px-3.5 min-h-[44px] text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#EFE6D6] dark:hover:bg-[#2A221C] transition flex items-center gap-2 cursor-pointer"
                                          >
                                            <Power className="w-3.5 h-3.5 text-zinc-400" />
                                            <span>{story.status === 'Publié' ? t('menu.unpublish') : t('menu.publish')}</span>
                                          </button>
                                          
                                          <div className="border-t border-gray-100 dark:border-[#3A2F27] my-1" />
                                          
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setExpandedMenuStoryId(null);
                                              setStoryToDelete(story);
                                            }}
                                            className="w-full px-3.5 min-h-[44px] text-[13px] font-extrabold text-[#C2412A] dark:text-[#FF8A6E] hover:bg-[#9B78EA]/15 transition flex items-center gap-2 cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            <span>{t('menu.delete')}</span>
                                          </button>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                </div>
                                
                                <h3 className="font-serif text-[19px] font-bold leading-tight tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1] line-clamp-2">
                                  {story.title}
                                </h3>
                                
                                <div className="flex items-center gap-1.5 text-[12px] text-[#6B5A48] dark:text-[#B8A992] pt-1">
                                  <Eye className="w-3.5 h-3.5 flex-shrink-0" />
                                  <span>{t('resonance.reads', { count: formatNumber(story.reads || 0) })}</span>
                                </div>
                              </div>

                              <div className="mt-3 space-y-2">
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    id={`edit-story-meta-${story.id}`}
                                    onClick={() => handleOpenEditStory(story)}
                                    className="min-h-[44px] min-w-0 px-1 whitespace-nowrap rounded-full bg-[#EFE9F7] dark:bg-[#2A221C] text-[#5B3FA8] dark:text-[#F1E8DA] hover:bg-[#E5DCF5] dark:hover:bg-[#2A221C] text-[13px] font-bold transition duration-150 flex items-center justify-center gap-1.5"
                                    title={t('menu.editTitle')}
                                  >
                                    <Edit className="w-3.5 h-3.5 text-zinc-400 shrink-0 max-[380px]:hidden" />
                                    <span>{t('workshop.edit')}</span>
                                  </button>

                                  <button
                                    id={`manage-chapters-studio-${story.id}`}
                                    onClick={() => setManagingStoryChapters(story)}
                                    className="min-h-[44px] min-w-0 px-1 whitespace-nowrap bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] text-[13px] font-extrabold rounded-full transition duration-150 flex items-center justify-center gap-1.5"
                                    title={t('menu.chaptersTitle')}
                                  >
                                    <FileText className="w-3.5 h-3.5 shrink-0 max-[380px]:hidden" />
                                    <span>{t('menu.chapters')}</span>
                                  </button>
                                </div>

                                <button
                                  id={`publish-toggle-${story.id}`}
                                  onClick={() => handleToggleStoryPublish(story)}
                                  className={`w-full min-h-[44px] px-2.5 rounded-full text-[13px] font-bold underline-offset-4 hover:underline transition duration-150 flex items-center justify-center gap-1.5 ${
                                    story.status === 'Publié' 
                                      ? 'text-[#6B5A48] dark:text-[#B8A992]' 
                                      : 'text-[#7C3AED] dark:text-[#B9A2F1]'
                                  }`}
                                  title={story.status === 'Publié' ? t('menu.toDraft') : t('menu.publishStory')}
                                >
                                  <Power className="w-3 h-3" />
                                  <span>{story.status === 'Publié' ? t('menu.takeDown') : t('chapterStatus.publish')}</span>
                                </button>
                              </div>
                            </div>

                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Dynamic premium confirmation delete modal */}
      {storyToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in font-sans">
          <div className="bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[22px] max-w-sm w-full p-6 shadow-[0_2px_12px_rgba(124,58,237,0.08)] relative">
            <div className="text-center space-y-4">
              <div className="w-12 h-12 bg-[#9B78EA] text-[#241A14] rounded-full flex items-center justify-center mx-auto mb-2">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-bold text-xl tracking-[-0.02em] text-[#241A14] dark:text-gray-50 leading-tight">
                {t('deleteModal.title', { title: storyToDelete.title })}
              </h3>
              <p className="text-xs text-gray-400 dark:text-zinc-400 leading-relaxed">
                {t('deleteModal.desc')}
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  id="confirm-delete-cancel"
                  onClick={() => setStoryToDelete(null)}
                  className="w-full py-2 bg-[#EFE9F7] dark:bg-[#2A221C] text-[#5B3FA8] dark:text-[#F1E8DA] hover:bg-[#E5DCF5] dark:hover:bg-[#2A221C] rounded-full min-h-[44px] text-xs font-extrabold transition cursor-pointer"
                >
                  {t('common:cancel')}
                </button>
                <button
                  id="confirm-delete-ok"
                  onClick={() => {
                    onDeleteStory(storyToDelete.id);
                    setStoryToDelete(null);
                  }}
                  className="w-full py-2 bg-[#7C3AED] hover:bg-[#6A2FCF] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D] rounded-full min-h-[44px] text-xs font-extrabold transition cursor-pointer"
                >
                  {t('deleteModal.confirm')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

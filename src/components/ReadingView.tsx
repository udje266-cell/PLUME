import AnonymousAvatar from './AnonymousAvatar';
import { confirmDelete } from './ui/ConfirmHost';
import UserFrame from './UserFrame';
import { isAnonymousAuthorId } from '../utils/anonymousAuthor';
import { loadScopedQuotes, quotesKeyFor } from '../utils/savedQuotesStorage';
import { useAndroidBack } from '../utils/backButton';
import CommentAuthor from './rewards/CommentAuthor';
import LegendName from './LegendName';
import CommentBannerFrame from './rewards/CommentBannerFrame';
import { escapeText, sanitizeInlineHtml, plainFromHtml, contentToParagraphs } from '../utils/chapterParagraphs';
import { openReport } from './moderation/MemberModeration';
import LiveReadingProgress from './LiveReadingProgress';
import ReaderToast, { useReaderToast } from './ReaderToast';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  ArrowLeft, 
  BookOpen, 
  ChevronLeft, 
  ChevronRight, 
  ChevronDown,
  ChevronUp,
  FileText, 
  Heart, 
  Star, 
  MessageCircle, 
  Type, 
  Plus, 
  Trash2,
  BookmarkCheck,
  Check,
  Volume2,
  VolumeX,
  Headphones,
  Play,
  Pause,
  Highlighter,
  StickyNote,
  X,
  Sparkles,
  Info,
  Maximize2,
  Minimize2,
  Smile,
  Copy,
  Sliders,
  Compass,
  CornerDownRight,
  Bookmark,
  Download,
  Palette,
  Share2,
  Image as ImageIcon,
  List, ScrollText, Settings,
  Mic,
} from 'lucide-react';
import { Story, Chapter, Comment, User } from '../types';
import { downloadBook, isDownloaded, removeDownload } from '../utils/offline';
import { CHAPTER_READ_PERCENT, getBookProgress, saveBookProgress, getScrollParent, buildParaMeta, bookPercentFromParagraph, chapterParaFraction, paragraphFromChapterFraction } from '../utils/readingProgress';
import { authHeaders } from '../utils/auth';
import { ReaderPrefs, DEFAULT_READER_PREFS, sanitizeReaderPrefs, resolveTheme, fontCss, MARGIN_PX, PARA_GAP_EM, themeBackground } from '../utils/readerPrefs';
import ReaderSettingsSheet from './ReaderSettingsSheet';
import { sanitizePremiumVoice, effectivePremiumVoice, shouldTryPremium, choosePlaybackMode, narratorById, type PremiumVoiceChoice, type PremiumAudioInfo } from '../utils/premiumVoice';
import { fetchPremiumAudio, peekPremiumAudio, preloadPremium, releasePreloaded, playPremium, stopPremium, setPremiumRate, requestPremiumAudio } from './reader/premiumPlayer';
import { decideChapterStart, shouldPreSynthesize, withTimeout, PREMIUM_DECISION_TIMEOUT_MS, PRESYNTH_DELAY_MS } from '../utils/audioStart';
import { NarratorSheet } from './reader/NarratorPicker';
import SoundtrackPlayer from './reader/SoundtrackPlayer';
import { chapterMinutes, formatMinutes } from '../utils/readingTime';
import { spatializeElement, makeOrbitPanner, type SpatialHandle } from '../utils/spatialAudio';
import { loadFeatures, useFeatures } from '../utils/features';
import { ttsSupported, loadVoices, pickFrenchVoice, speakText, speakNeural, speakPiper, getLastPiperError, neuralTtsAvailable, unlockNeuralAudio, ttsCancel, type VoiceGender } from '../utils/tts';
import { piperSupported, prefetch as piperPrefetch, preloadPiperModel } from '../utils/piper/engine';
import { splitForSpeech, SENTENCE_LOOKAHEAD } from '../utils/speechSentences';
import { diagSoundStart, diagStart, formatAudioDiag, getAudioDiagEnabled, onAudioDiag } from '../utils/audioDiag';
import { usePiperVoice } from './reader/usePiperVoice';
import PiperDownloadBanner from './reader/PiperDownloadBanner';
import { trackEvent, flushEvents } from '../utils/telemetry';
import SimilarStories from './SimilarStories';
import { useTranslation } from 'react-i18next';
import LicenseNotice from './license/LicenseNotice';
import { isAllRightsReserved, copyDecision, withAttribution, licenseAllowsTranslation, clampQuote, copyrightNotice, SHORT_QUOTE_MAX_CHARS } from '../utils/storyLicense';
import { formatDate, formatNumber } from '../i18n/format';
import { labelGenre } from '../i18n/taxonomy';
import TranslationBar from './reader/TranslationBar';
import { useChapterTranslation } from './reader/useChapterTranslation';
import { normalizeStoryLanguage, isRtlLanguage } from '../utils/storyLanguage';
import { Capacitor } from '@capacitor/core';
import DawnSky from './reader/DawnSky';
import { App as CapacitorApp } from '@capacitor/app';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Media } from '@capacitor-community/media';

// ── Rendu du contenu de chapitre avec mise en forme inline (gras/italique/
// souligne). Le contenu peut etre du HTML leger (nouveaux chapitres ecrits dans
// l'editeur WYSIWYG) ou du texte simple (anciens chapitres). On NE GARDE que les
// balises inline sures pour eviter toute injection.
interface ReadingViewProps {
  story: Story;
  onBack: () => void;
  currentUser: User;
  onToggleFeatured?: (storyId: string) => void;
  onFollowAuthor: (authorId: string) => void;
  comments: Comment[];
  onAddComment: (chapterId: string, content: string, paragraphIndex?: number | null) => void;
  onLikeComment: (commentId: string) => void;
  onAddReply: (commentId: string, content: string) => void;
  onDeleteComment: (commentId: string) => void;
  onToggleFavorite: (storyId: string) => void;
  isFavorited: boolean;
  onToggleStoryLike: (storyId: string) => void;
  isLiked: boolean;
  onRateStory: (storyId: string, value: number) => void;
  userRating: number;
  onMarkChapterRead: (storyId: string, chapterId: string) => void;
  onChapterFullyRead: (storyId: string, chapterId: string) => void;
  readChapters: string[];
  onOpenDiscussion: (partnerId: string) => void;
  currentlyReading: string[];
  completedStories: string[];
  readLater: string[];
  onToggleCurrentlyReading: (storyId: string) => void;
  onToggleCompletedStories: (storyId: string) => void;
  onToggleReadLater: (storyId: string) => void;
  onViewProfile?: (userId: string) => void;
  // Ouvre un autre récit en lecture (section « Les lecteurs ont aussi aimé »).
  onSelectStory?: (story: Story) => void;
  // Chapitre d'entrée choisi depuis la fiche d'œuvre (prioritaire sur la reprise).
  initialChapterIndex?: number;
  // Ouvert depuis une notification de commentaire : on affiche ce commentaire
  // (bon paragraphe, fil ouvert, champ de réponse prêt).
  focusComment?: { chapterId: string; commentId: string; paragraphIndex?: number | null } | null;
}

type ReadingTheme = 'light' | 'sepia' | 'dark' | 'dimmed';
type SoundscapeType = 'none' | 'rain' | 'forest' | 'fireplace' | 'library' | 'ocean' | 'breeze';

// Vrais sons d'ambiance (Mixkit, libres et hotlinkables) — bien plus réalistes
// que la synthèse. Si une URL échoue (hors ligne / erreur réseau), on bascule
// automatiquement sur le synthétiseur de secours.
// Une voix qui « finit » plus vite que ça sans avoir parlé a échoué.
/** Part du chapitre parcourue a partir de laquelle il compte comme lu. */
const CHAPTER_READ_RATIO = CHAPTER_READ_PERCENT / 100;
const MIN_SPEECH_DURATION_MS = 300;
/** Silence a partir duquel le diagnostic le signale pendant la lecture. */
const DIAG_GAP_TOAST_MS = 500;
/** Le surlignage suit la voix apres ce delai : le rendu ne retarde pas le son. */
const UI_FOLLOW_DELAY_MS = 300;

// Fonds de PlumeCard : nuances de la charte (violet du logo, crème, brun sombre).
const PLUMECARD_BGS: { id: Exclude<PlumeCardBgType, 'custom'>; label: string; stops: [string, string, string]; dark: boolean }[] = [
  { id: 'sunset', label: 'Lavande', stops: ['#D7C9F7', '#B9A2F1', '#9B78EA'], dark: false },
  { id: 'cosmic', label: 'Nuit', stops: ['#14100D', '#5626A8', '#8656E6'], dark: true },
  { id: 'emerald', label: 'Améthyste', stops: ['#5626A8', '#6A2FCF', '#7C3AED'], dark: true },
  { id: 'aurora', label: 'Aurore', stops: ['#1E1814', '#6A2FCF', '#B9A2F1'], dark: true },
  { id: 'gold', label: 'Parchemin', stops: ['#FAF8FD', '#F5F2FD', '#EBE4FB'], dark: false },
  { id: 'neon', label: 'Plume', stops: ['#6A2FCF', '#8656E6', '#B9A2F1'], dark: true },
  { id: 'dark', label: 'Encre', stops: ['#14100D', '#1E1814', '#241A14'], dark: true },
  { id: 'minimal', label: 'Papier', stops: ['#FAF8FD', '#ECE7F3', '#D7C9F7'], dark: false },
];

const REAL_SOUND_URLS: Partial<Record<SoundscapeType, string>> = {
  rain: 'https://assets.mixkit.co/active_storage/sfx/1247/1247-preview.mp3',     // Long rain ambience
  forest: 'https://assets.mixkit.co/active_storage/sfx/2472/2472-preview.mp3',   // Morning birds
  ocean: 'https://assets.mixkit.co/active_storage/sfx/3126/3126-preview.mp3',    // Water flowing ambience loop
  breeze: 'https://assets.mixkit.co/active_storage/sfx/2658/2658-preview.mp3',   // Wind blowing ambience
  library: 'https://assets.mixkit.co/active_storage/sfx/2414/2414-preview.mp3',  // Ambiance nocturne feutree (pas de vrai son de bibliotheque chez Mixkit)
};
type FontStyleType = 'sans' | 'serif' | 'classic' | 'mono';
type LineSpacingType = 'tight' | 'normal' | 'loose';
type PlumeCardBgType = 'sunset' | 'cosmic' | 'emerald' | 'aurora' | 'gold' | 'neon' | 'dark' | 'minimal' | 'custom';
type PlumeCardFontType = 'serif' | 'sans' | 'mono' | 'handwritten' | 'playfair' | 'garamond' | 'cinzel' | 'cursive' | 'poetic' | 'bold';


interface FloatingEmoji {
  id: number;
  emoji: string;
  x: number;
  y: number;
}

// Client-side Web Audio Soundscape Synthesizer
class WebAudioSoundSynth {
  audioCtx: AudioContext | null = null;
  gainNode: GainNode | null = null;
  nodes: AudioNode[] = [];
  intervalId: any = null;
  orbit: { node: AudioNode; stop: () => void } | null = null;

  start(type: string, volume: number) {
    this.stop();
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      this.audioCtx = new AudioContextClass();
      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.setValueAtTime(volume, this.audioCtx.currentTime);
      // Spatialisation 3D : la nappe sonore synthétisée tourne autour de
      // l'auditeur (HRTF) pour un rendu immersif au casque, comme le son réel.
      this.orbit = makeOrbitPanner(this.audioCtx);
      this.gainNode.connect(this.orbit.node);
      this.orbit.node.connect(this.audioCtx.destination);

      // Bruit COLORÉ (et non blanc) pour un rendu naturel : le bruit rose (1/f)
      // et le bruit brun (1/f²) imitent la pluie, l'océan et le vent bien plus
      // fidèlement que le bruit blanc, qui « siffle ». Buffers stéréo +
      // décorrélés gauche/droite pour une vraie largeur immersive.
      const createNoiseBuffer = (duration = 2, color: 'white' | 'pink' | 'brown' = 'pink') => {
        if (!this.audioCtx) return null;
        const bSize = Math.floor(this.audioCtx.sampleRate * duration);
        const buf = this.audioCtx.createBuffer(2, bSize, this.audioCtx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const data = buf.getChannelData(ch);
          if (color === 'brown') {
            let last = 0;
            for (let i = 0; i < bSize; i++) {
              const white = Math.random() * 2 - 1;
              last = (last + 0.02 * white) / 1.02;
              data[i] = last * 3.5;
            }
          } else if (color === 'pink') {
            let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
            for (let i = 0; i < bSize; i++) {
              const white = Math.random() * 2 - 1;
              b0 = 0.99886 * b0 + white * 0.0555179;
              b1 = 0.99332 * b1 + white * 0.0750759;
              b2 = 0.96900 * b2 + white * 0.1538520;
              b3 = 0.86650 * b3 + white * 0.3104856;
              b4 = 0.55000 * b4 + white * 0.5329522;
              b5 = -0.7616 * b5 - white * 0.0168980;
              data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
              b6 = white * 0.115926;
            }
          } else {
            for (let i = 0; i < bSize; i++) data[i] = Math.random() * 2 - 1;
          }
        }
        return buf;
      };

      const setupNoiseSource = (filterFreq: number, filterType: BiquadFilterType = 'lowpass', q = 1, bufferDuration = 2, color: 'white' | 'pink' | 'brown' = 'pink') => {
        if (!this.audioCtx || !this.gainNode) return null;
        const buf = createNoiseBuffer(bufferDuration, color);
        if (!buf) return null;
        const src = this.audioCtx.createBufferSource();
        src.buffer = buf;
        src.loop = true;

        const filter = this.audioCtx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.setValueAtTime(filterFreq, this.audioCtx.currentTime);
        filter.Q.setValueAtTime(q, this.audioCtx.currentTime);

        src.connect(filter);
        filter.connect(this.gainNode);
        src.start();
        this.nodes.push(src);
        return { src, filter };
      };

      if (type === 'rain') {
        setupNoiseSource(600, 'lowpass', 1, 3);
        
        const crackleInterval = setInterval(() => {
          if (!this.audioCtx || !this.gainNode) return;
          const osc = this.audioCtx.createOscillator();
          const pGain = this.audioCtx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(140 + Math.random() * 500, this.audioCtx.currentTime);
          
          pGain.gain.setValueAtTime(0.015 * Math.random(), this.audioCtx.currentTime);
          pGain.gain.exponentialRampToValueAtTime(0.0001, this.audioCtx.currentTime + 0.04);
          
          osc.connect(pGain);
          pGain.connect(this.gainNode);
          osc.start();
          osc.stop(this.audioCtx.currentTime + 0.05);
        }, 140);
        this.intervalId = crackleInterval;
      } 
      else if (type === 'forest') {
        const air = setupNoiseSource(350, 'lowpass', 1.2, 4);
        if (air) {
          const lfo = this.audioCtx.createOscillator();
          const lfoGain = this.audioCtx.createGain();
          lfo.frequency.setValueAtTime(0.12, this.audioCtx.currentTime);
          lfoGain.gain.setValueAtTime(120, this.audioCtx.currentTime);
          lfo.connect(lfoGain);
          lfoGain.connect(air.filter.frequency);
          lfo.start();
          this.nodes.push(lfo);
        }

        const birdInterval = setInterval(() => {
          if (!this.audioCtx || !this.gainNode) return;
          const t = this.audioCtx.currentTime;
          const osc = this.audioCtx.createOscillator();
          const g = this.audioCtx.createGain();
          osc.type = 'sine';
          
          const baseFreq = 2200 + Math.random() * 1200;
          osc.frequency.setValueAtTime(baseFreq, t);
          osc.frequency.exponentialRampToValueAtTime(baseFreq + 400, t + 0.08);
          osc.frequency.exponentialRampToValueAtTime(baseFreq - 200, t + 0.18);
          
          g.gain.setValueAtTime(0.004 * Math.random(), t);
          g.gain.linearRampToValueAtTime(0.012, t + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
          
          osc.connect(g);
          g.connect(this.gainNode);
          osc.start();
          osc.stop(t + 0.22);
        }, 3400);
        this.intervalId = birdInterval;
      }
      else if (type === 'fireplace') {
        setupNoiseSource(90, 'lowpass', 1, 2, 'brown');
        
        const woodCrackles = setInterval(() => {
          if (!this.audioCtx || !this.gainNode) return;
          const t = this.audioCtx.currentTime;
          const osc = this.audioCtx.createOscillator();
          const g = this.audioCtx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(7000 + Math.random() * 3500, t);
          
          g.gain.setValueAtTime(0.04 * Math.random(), t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
          
          osc.connect(g);
          g.connect(this.gainNode);
          osc.start();
          osc.stop(t + 0.025);
        }, 180);
        this.intervalId = woodCrackles;
      }
      else if (type === 'library') {
        setupNoiseSource(140, 'lowpass', 0.6, 5);
        
        const libraryTones = setInterval(() => {
          if (!this.audioCtx || !this.gainNode) return;
          if (Math.random() < 0.15) {
            const t = this.audioCtx.currentTime;
            const osc = this.audioCtx.createOscillator();
            const g = this.audioCtx.createGain();
            osc.frequency.setValueAtTime(180 + Math.random() * 60, t);
            g.gain.setValueAtTime(0.005, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
            osc.connect(g);
            g.connect(this.gainNode);
            osc.start();
            osc.stop(t + 1.3);
          }
        }, 4000);
        this.intervalId = libraryTones;
      }
      else if (type === 'ocean') {
        const wave = setupNoiseSource(500, 'lowpass', 1, 4, 'brown');
        if (wave) {
          const lfo = this.audioCtx.createOscillator();
          const lfoGain = this.audioCtx.createGain();
          lfo.frequency.setValueAtTime(0.1, this.audioCtx.currentTime); // 10 seconds waveform cycle
          lfoGain.gain.setValueAtTime(160, this.audioCtx.currentTime);
          lfo.connect(lfoGain);
          lfoGain.connect(wave.filter.frequency);
          lfo.start();
          this.nodes.push(lfo);
        }
      }
      else if (type === 'breeze') {
        const wind = setupNoiseSource(280, 'lowpass', 1.8, 4);
        if (wind) {
          const lfo = this.audioCtx.createOscillator();
          const lfoGain = this.audioCtx.createGain();
          lfo.frequency.setValueAtTime(0.06, this.audioCtx.currentTime);
          lfoGain.gain.setValueAtTime(140, this.audioCtx.currentTime);
          lfo.connect(lfoGain);
          lfoGain.connect(wind.filter.frequency);
          lfo.start();
          this.nodes.push(lfo);
        }
      }
    } catch (e) {
      console.warn("Could not start Web Audio Synth", e);
    }
  }

  setVolume(volume: number) {
    if (this.gainNode && this.audioCtx) {
      this.gainNode.gain.setValueAtTime(volume, this.audioCtx.currentTime);
    }
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.nodes.forEach(node => {
      try {
        (node as any).stop();
      } catch (e) {}
    });
    this.nodes = [];
    if (this.orbit) {
      try { this.orbit.stop(); } catch (e) {}
      this.orbit = null;
    }
    if (this.audioCtx) {
      try {
        this.audioCtx.close();
      } catch (e) {}
      this.audioCtx = null;
    }
    this.gainNode = null;
  }
}

/** Commentaires + reponses : chaque message compte. */
function countWithReplies(list: { replies?: unknown[] }[]): number {
  return list.reduce((n, c) => n + 1 + (c.replies?.length || 0), 0);
}

export default function ReadingView({
  story,
  onBack,
  onSelectStory,
  initialChapterIndex,
  focusComment = null,
  currentUser,
  onToggleFeatured,
  onFollowAuthor,
  comments,
  onAddComment,
  onLikeComment,
  onAddReply,
  onDeleteComment,
  onToggleFavorite,
  isFavorited,
  onToggleStoryLike,
  isLiked,
  onRateStory,
  userRating,
  onMarkChapterRead,
  onChapterFullyRead,
  readChapters,
  onOpenDiscussion,
  currentlyReading,
  completedStories,
  readLater,
  onToggleCurrentlyReading,
  onToggleCompletedStories,
  onToggleReadLater,
  onViewProfile
}: ReadingViewProps) {
  const { t } = useTranslation('reader');
  
  // Custom States
  // Reprise PAR LIVRE : on restaure le chapitre exact où l'utilisateur s'était
  // arrêté pour CE récit (et non le dernier livre lu, toutes œuvres confondues).
  const [activeChapterIndex, setActiveChapterIndex] = useState<number>(() => {
    // Chapitre explicitement choisi sur la fiche d'œuvre : il prime.
    if (typeof initialChapterIndex === 'number' && initialChapterIndex >= 0 && initialChapterIndex < story.chapters.length) {
      return initialChapterIndex;
    }
    try {
      const saved = getBookProgress(currentUser.id, story.id);
      if (saved && saved.chapterIndex >= 0 && saved.chapterIndex < story.chapters.length) {
        return saved.chapterIndex;
      }
    } catch (e) {
      console.error('[ReadingView] Error restoring reading progress:', e);
    }
    return 0;
  });
  // Suivi de la progression de lecture réelle (défilement) pour CE récit.
  const readerRootRef = useRef<HTMLDivElement>(null);

  // Téléchargement hors-ligne de ce récit.
  const [downloaded, setDownloaded] = useState<boolean>(() => isDownloaded(story.id));
  const toggleDownload = () => {
    if (downloaded) {
      removeDownload(story.id);
      setDownloaded(false);
    } else {
      const ok = downloadBook(story);
      setDownloaded(ok);
      if (!ok) showToast(t('toast.downloadFailed'), "error");
    }
  };

  // Valeurs initiales issues des PRÉFÉRENCES DE LECTURE du profil (réellement
  // appliquées ici ; l'utilisateur peut toujours ajuster ensuite dans la liseuse).
  const prefFontSize = ((): number => {
    switch (currentUser.readingFontSize) {
      case 'Petit': return 16;
      case 'Grand': return 24;
      case 'Tres Grand': return 30;
      case 'Standard': return 18;
      default: return 18;
    }
  })();
  const prefFontStyle = ((): FontStyleType => {
    switch (currentUser.readingFontFamily) {
      case 'Sans-Serif': return 'sans';
      case 'Monospace': return 'mono';
      case 'Serif': return 'serif';
      default: return 'serif';
    }
  })();
  const prefTheme = ((): ReadingTheme => {
    switch (currentUser.readingTheme) {
      case 'Clair': return 'light';
      case 'Sombre': return 'dark';
      case 'Sépia': return 'sepia';
      default: return 'sepia';
    }
  })();

  // Apparence de lecture PERSISTÉE par utilisateur : avant, tout réglage fait
  // en cours de lecture (taille, thème, interligne, police) était PERDU en
  // fermant le livre — il fallait tout re-régler à chaque session.
  const readingPrefsKey = `plume_reading_prefs_${currentUser.id}`;
  // Lu une seule fois (au montage) : n'est utile qu'aux initialiseurs d'etat.
  const [rawSaved] = useState<any>(() => { try { return JSON.parse(localStorage.getItem(readingPrefsKey) || '{}') || {}; } catch { return {}; } });
  // Préférences d'affichage (thème, police, mise en page, défilement…),
  // validées et migrées depuis l'ancien format (fontStyle/lineSpacing/readingTheme).
  const [prefs, setPrefsState] = useState<ReaderPrefs>(() => sanitizeReaderPrefs(rawSaved, {
    ...DEFAULT_READER_PREFS,
    fontSize: prefFontSize,
    theme: prefTheme === 'dark' ? 'oled' : prefTheme === 'dimmed' ? 'graphite' : prefTheme,
    font: prefFontStyle === 'sans' ? 'roboto' : prefFontStyle === 'mono' ? 'firacode' : 'literata',
  }));
  const setPrefs = (patch: Partial<ReaderPrefs>) => setPrefsState((cur) => ({ ...cur, ...patch }));
  const fontSize = prefs.fontSize;
  const T = resolveTheme(prefs.theme);
  // Liseuse Premiere aube : ciel anime + ornements dores.
  const isDawn = T.sky === 'dawn';
  // « Livre audio » (synthèse vocale). Activable/désactivable, réglable en vitesse.
  const [audiobookEnabled, setAudiobookEnabled] = useState<boolean>(typeof rawSaved.audiobookEnabled === 'boolean' ? rawSaved.audiobookEnabled : true);
  // Lecteur audio replie en une petite pastille (pour ne pas encombrer l'ecran).
  const [audioMini, setAudioMini] = useState<boolean>(typeof rawSaved.audioMini === 'boolean' ? rawSaved.audioMini : true);
  const [speechRate, setSpeechRate] = useState<number>(Number.isFinite(Number(rawSaved.speechRate)) ? Math.min(2, Math.max(0.5, Number(rawSaved.speechRate))) : 1);
  const [voiceGender, setVoiceGender] = useState<VoiceGender>(rawSaved.voiceGender === 'male' ? 'male' : 'female');
  const [storedPremiumVoice, setPremiumVoice] = useState<PremiumVoiceChoice>(sanitizePremiumVoice(rawSaved.premiumVoice));
  // CADENAS (SERVER_VOICES_ENABLED cote serveur) : narrateurs premium et voix
  // serveur inutilisables ; seule la voix standard (Piper, repli telephone) joue.
  const serverVoicesOn = useFeatures().serverVoices;
  const premiumVoice = effectivePremiumVoice(storedPremiumVoice, serverVoicesOn);
  // Un lecteur qui avait choisi un narrateur premium est ramene sur la voix standard.
  useEffect(() => {
    let alive = true;
    loadFeatures().then((f) => { if (alive && !f.serverVoices) setPremiumVoice('standard'); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    try { localStorage.setItem(readingPrefsKey, JSON.stringify({ ...prefs, audiobookEnabled, audioMini, speechRate, voiceGender, premiumVoice: storedPremiumVoice })); } catch { /* plein */ }
  }, [prefs, audiobookEnabled, audioMini, speechRate, voiceGender, storedPremiumVoice, readingPrefsKey]);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  
  // Interactive Custom controls
  const [isImmersive, setIsImmersive] = useState<boolean>(false);
  const { toast, showToast, dismiss: dismissToast } = useReaderToast();
  // Voix Piper sur l'appareil (gratuite, hors ligne apres telechargement).
  const { download: piperDownload, resolveVoice: resolvePiperVoice, readyVoice: readyPiperVoice } = usePiperVoice((m) => showToast(m));
  // Chapitres ouverts pendant cette session : « Entamé » dans le sommaire.
  const [visitedChapters, setVisitedChapters] = useState<string[]>([]);
  const [isCinemaMode, setIsCinemaMode] = useState<boolean>(false);
  const [activeParagraphIndex, setActiveParagraphIndex] = useState<number>(0);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [isChaptersOpen, setIsChaptersOpen] = useState(false);
  // Commentaires d'un paragraphe précis (null = tout le chapitre).
  const [commentParagraph, setCommentParagraph] = useState<number | null>(null);
  // Paragraphe dont la barre d'actions (♥, citation, surlignage…) est ouverte.
  const [toolsIdx, setToolsIdx] = useState<number | null>(null);
  
  // Soundscape
  const [activeSoundscape, setActiveSoundscape] = useState<SoundscapeType>('none');
  const [soundVolume, setSoundVolume] = useState<number>(0.4);
  const soundSynthRef = useRef<WebAudioSoundSynth | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const spatialRef = useRef<SpatialHandle | null>(null);
  // Son immersif « 3D » (spatialisation HRTF pour casque/écouteurs).
  const [spatialAudioOn, setSpatialAudioOn] = useState<boolean>(true);

  // Discrete interactions & reactions
  const [passageLikes, setPassageLikes] = useState<Record<string, number>>({});
  const [likedPassagesMe, setLikedPassagesMe] = useState<Record<string, boolean>>({});

  // ── ANNOTATIONS PRIVÉES (surlignage + note perso, ancrées au paragraphe) ──
  // Clé = `${chapterId}:${paragraphIndex}`. Chargées une fois pour le récit.
  type Annotation = { id?: string; color?: string | null; note?: string | null };
  const [annotations, setAnnotations] = useState<Record<string, Annotation>>({});
  // Miroir synchrone (lu par saveAnnotation pour eviter les closures perimees).
  const annotationsRef = useRef(annotations);
  annotationsRef.current = annotations;
  const [noteEditor, setNoteEditor] = useState<{ idx: number; value: string } | null>(null);
  const HIGHLIGHT_COLOR = '#fbbf24'; // ambre doux
  const annKey = (chapterId: string, idx: number) => `${chapterId}:${idx}`;

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/me/annotations?storyId=${encodeURIComponent(story.id)}`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: any[]) => {
        if (cancelled || !Array.isArray(rows)) return;
        const map: Record<string, Annotation> = {};
        for (const a of rows) map[annKey(a.chapterId, a.paragraphIndex)] = { id: a.id, color: a.color, note: a.note };
        setAnnotations(map);
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.id]);

  // Enregistre l'annotation d'un paragraphe (surlignage et/ou note). Vide -> supprime.
  const saveAnnotation = (idx: number, next: { color?: string | null; note?: string | null }) => {
    const chapterId = activeChapter.id;
    const key = annKey(chapterId, idx);
    // Lecture via ref : deux clics rapides (surlignage + note) ne s'ecrasent plus.
    const previous = annotationsRef.current[key];
    const cur = previous || {};
    const color = next.color !== undefined ? next.color : (cur.color ?? null);
    const note = next.note !== undefined ? next.note : (cur.note ?? null);
    setAnnotations((prev) => {
      const n = { ...prev };
      if (!color && !note) delete n[key];
      else n[key] = { ...cur, color, note };
      annotationsRef.current = n;
      return n;
    });
    const rollback = () => {
      setAnnotations((prev) => {
        const n = { ...prev };
        if (previous) n[key] = previous; else delete n[key];
        annotationsRef.current = n;
        return n;
      });
      showToast(t('toast.syncFailed'), 'error');
    };
    fetch('/api/me/annotations', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ storyId: story.id, chapterId, paragraphIndex: idx, color, note }),
    })
      .then((r) => { if (!r.ok) throw new Error(`annotation ${r.status}`); return r.json(); })
      .then((row) => { if (row && row.id) setAnnotations((prev) => (prev[key] ? { ...prev, [key]: { ...prev[key], id: row.id } } : prev)); })
      .catch(rollback);
  };
  const toggleHighlight = (idx: number) => {
    const cur = annotations[annKey(activeChapter.id, idx)];
    saveAnnotation(idx, { color: cur?.color ? null : HIGHLIGHT_COLOR });
  };
  // Citations : clé SCOPÉE PAR UTILISATEUR (l'ancienne clé globale faisait fuir
  // le carnet d'un compte vers l'autre sur le même appareil) + persistance
  // serveur (survit au changement d'appareil, identique app/PWA).
  const quotesStorageKey = quotesKeyFor(currentUser.id);
  const [savedQuotes, setSavedQuotes] = useState<string[]>(() => {
    // Migration UNIQUE de l'ancienne cle globale vers ce compte, puis suppression.
    try { return loadScopedQuotes(localStorage, currentUser.id); } catch { return []; }
  });
  // content → id serveur, pour pouvoir supprimer une citation côté serveur.
  const quoteIdsRef = useRef<Record<string, string>>({});
  // Citations retirees avant le retour de leur POST : supprimees des que l'id arrive.
  const pendingQuoteDeletesRef = useRef<Set<string>>(new Set());

  // Hydratation serveur (une fois) : fusionne les citations du compte et pousse
  // celles que le serveur ne connaît pas encore (migration douce).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch('/api/me/quotes', { headers: authHeaders() });
        if (!r.ok || cancelled) return;
        const list = await r.json();
        const map: Record<string, string> = {};
        for (const q of list) map[q.content] = q.id;
        quoteIdsRef.current = map;
        let local: string[] = [];
        try { local = JSON.parse(localStorage.getItem(quotesStorageKey) || '[]'); } catch { local = []; }
        // SÉQUENTIEL : une rafale de 100 POST simultanés saturait le réseau
        // (et multipliait les doublons si deux appareils migraient en même temps).
        for (const c of local.filter((content) => !map[content]).slice(0, 100)) {
          if (cancelled) break;
          try {
            const r2 = await fetch('/api/me/quotes', { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ content: c }) });
            if (r2.ok) { const q = await r2.json(); if (q) quoteIdsRef.current[q.content] = q.id; }
          } catch { break; }
        }
        if (!cancelled) setSavedQuotes((prev) => Array.from(new Set([...prev, ...list.map((q: any) => q.content)])));
      } catch { /* hors-ligne : le carnet local reste utilisable */ }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [floatingEmojis, setFloatingEmojis] = useState<FloatingEmoji[]>([]);
  const emojiIdCounter = useRef<number>(0);

  // standard comment states
  const [newCommentText, setNewCommentText] = useState('');
  const [replyText, setReplyText] = useState<{ [key: string]: string }>({});
  const [activeReplyBox, setActiveReplyBox] = useState<string | null>(null);

  // Lyricard states
  const [isLyricardOpen, setIsLyricardOpen] = useState<boolean>(false);
  const [lyricText, setLyricText] = useState<string>('');
  const [lyricBg, setLyricBg] = useState<PlumeCardBgType>('sunset');
  const [lyricFontSize, setLyricFontSize] = useState<number>(22);
  const [lyricFontColor, setLyricFontColor] = useState<string>('#ffffff');
  const [lyricTextStyle, setLyricTextStyle] = useState<PlumeCardFontType>('serif');
  const [lyricCustomBg, setLyricCustomBg] = useState<string | null>(null);
  const [lyricAlign, setLyricAlign] = useState<'left' | 'center' | 'right'>('center');
  const [exportingLyricard, setExportingLyricard] = useState<boolean>(false);
  
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastSelectedTextRef = useRef<string>('');
  const lyricCustomBgImageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!isLyricardOpen) return;

    const frame = window.requestAnimationFrame(() => {
      drawPlumeCard(previewCanvasRef.current);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [isLyricardOpen, lyricText, lyricBg, lyricTextStyle, lyricAlign, lyricCustomBg]);

  // Surligner/sélectionner du texte en temps réel
  useEffect(() => {
    const handleSelectionChange = () => {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const text = selection.toString().trim();
        if (text) {
          lastSelectedTextRef.current = text;
        }
      }
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, []);

  // Chapitre actif robuste : une œuvre SANS chapitre publié arrive avec
  // `chapters: []` (chapitres brouillons filtrés côté serveur pour les lecteurs).
  // On fournit alors un chapitre de repli pour ne JAMAIS planter (écran de
  // lecture qui ne s'ouvre pas), et on affiche un état vide explicite.
  const hasChapters = Array.isArray(story.chapters) && story.chapters.length > 0;
  const activeChapter: Chapter = story.chapters?.[activeChapterIndex] || story.chapters?.[0] || {
    id: '__empty__', title: '', content: '', publishDate: '', isPublished: false, views: 0, reads: 0,
  };
  const isFollowing = (currentUser.following || []).includes(story.authorId);

  const isOwnStory = story.authorId === currentUser.id;
  // « J'aime » PAR CHAPITRE (comme les vues) : chapitres aimes par le lecteur
  // et compteurs locaux, mis a jour tout de suite puis confirmes par le serveur.
  const [likedChapters, setLikedChapters] = useState<Set<string>>(() => new Set());
  const [chapterLikeCounts, setChapterLikeCounts] = useState<Record<string, number>>({});
  const chapterLikeBusyRef = useRef<Set<string>>(new Set());
  // Choix faits pendant cette lecture : ils l'emportent sur la liste du serveur
  // si celle-ci arrive en retard (sinon un « j'aime » tout juste donne
  // semblait s'annuler).
  const chapterLikeLocalRef = useRef<Map<string, boolean>>(new Map());
  useEffect(() => {
    let cancelled = false;
    chapterLikeLocalRef.current = new Map();
    setLikedChapters(new Set());
    setChapterLikeCounts({});
    if (isOwnStory) return () => { cancelled = true; };
    fetch(`/api/stories/${encodeURIComponent(story.id)}/chapter-likes`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: any) => {
        if (cancelled || !data || !Array.isArray(data.liked)) return;
        const next = new Set<string>(data.liked.filter((x: unknown): x is string => typeof x === 'string'));
        chapterLikeLocalRef.current.forEach((liked, id) => { if (liked) next.add(id); else next.delete(id); });
        setLikedChapters(next);
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.id]);
  const chapterLikeCount = (ch: Chapter) => chapterLikeCounts[ch.id] ?? Math.max(0, ch.likes || 0);
  const toggleChapterLike = async (ch: Chapter) => {
    if (isOwnStory || !ch?.id || ch.id === '__empty__' || chapterLikeBusyRef.current.has(ch.id)) return;
    chapterLikeBusyRef.current.add(ch.id);
    const wasLiked = likedChapters.has(ch.id);
    const before = chapterLikeCount(ch);
    const apply = (liked: boolean, count: number) => {
      chapterLikeLocalRef.current.set(ch.id, liked);
      setLikedChapters((prev) => { const next = new Set(prev); if (liked) next.add(ch.id); else next.delete(ch.id); return next; });
      setChapterLikeCounts((prev) => ({ ...prev, [ch.id]: Math.max(0, count) }));
    };
    apply(!wasLiked, before + (wasLiked ? -1 : 1));
    try {
      const r = await fetch(`/api/chapters/${encodeURIComponent(ch.id)}/like`, { method: wasLiked ? 'DELETE' : 'POST', headers: authHeaders() });
      if (!r.ok) throw new Error(String(r.status));
      const data: any = await r.json().catch(() => null);
      if (data && typeof data.liked === 'boolean' && typeof data.likes === 'number') apply(data.liked, data.likes);
    } catch {
      apply(wasLiked, before);
    } finally {
      chapterLikeBusyRef.current.delete(ch.id);
    }
  };
  const activeChapterLiked = likedChapters.has(activeChapter.id);
  // Licence : « Tous droits réservés » => copie/sélection bloquées (sauf pour
  // l'auteur), citations courtes seulement ; CC => copie avec attribution.
  const { t: tLicense } = useTranslation('license');
  const isReservedWork = isAllRightsReserved(story.license);
  const copyProtected = isReservedWork && !isOwnStory;
  const handleProtectedCopy = (e: React.ClipboardEvent<HTMLElement>) => {
    if (isOwnStory) return;
    if (copyDecision(story.license) === 'block') {
      e.preventDefault();
      showToast(tLicense('protected'));
      return;
    }
    const text = window.getSelection()?.toString() || '';
    if (!text.trim()) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', withAttribution(text, { license: story.license, title: story.title, author: story.authorName, date: story.publishDate }));
    if (e.type === 'cut') return;
    showToast(tLicense('copiedWithCredit'));
  };

  // ── Traduction automatique (langue cible mémorisée par livre) ──
  const { i18n: i18nInstance } = useTranslation('translation-feature');
  const storyLang = normalizeStoryLanguage(story.language);
  const translation = useChapterTranslation({
    storyId: story.id,
    storyLanguage: story.language,
    allowTranslation: story.allowTranslation !== false && licenseAllowsTranslation(story.license),
    chapterId: activeChapter.id,
    uiLanguage: i18nInstance.language,
  });
  const translatedText = translation.active;
  const originalParagraphs = React.useMemo(() => contentToParagraphs(activeChapter.content), [activeChapter.content]);
  const translatedParagraphs = React.useMemo(
    () => (translatedText ? contentToParagraphs(translatedText.content) : null),
    [translatedText],
  );
  // Index de paragraphes non alignés => commentaires/surlignage/notes coupés
  // en mode traduit plutôt que rattachés au mauvais paragraphe.
  const paragraphFeaturesOff = !!translatedParagraphs && translatedParagraphs.length !== originalParagraphs.length;
  const displayLang = translatedText ? translatedText.lang : storyLang;
  const getCachedTranslationRef = useRef(translation.getCached);
  getCachedTranslationRef.current = translation.getCached;

  // Tomes (optionnels) indexés par id : vide => œuvre à lecture plate, aucun
  // changement visuel. Sert au sommaire groupé et au libellé « Tome X ».
  const tomesById = React.useMemo(() => {
    const m = new Map<string, { title: string; order: number }>();
    (story.tomes || []).forEach((t) => m.set(t.id, { title: t.title, order: t.order }));
    return m;
  }, [story.tomes]);
  const activeTome = activeChapter.tomeId ? tomesById.get(activeChapter.tomeId) : null;
  // Numéro du tome (1, 2…) et rang du chapitre DANS ce tome, pour afficher un
  // libellé lecteur correct « Tome X · Chapitre Y » (au lieu de deux fois
  // « Chapitre »). L'ordre des tomes est celui défini par l'auteur.
  const tomeLabel = React.useMemo(() => {
    if (!activeChapter.tomeId || tomesById.size === 0) return null;
    const sortedTomes = [...(story.tomes || [])].sort((a, b) => a.order - b.order);
    const tomeNumber = sortedTomes.findIndex((t) => t.id === activeChapter.tomeId) + 1;
    const inTome = story.chapters.filter((c) => c.tomeId === activeChapter.tomeId);
    const chapterInTome = inTome.findIndex((c) => c.id === activeChapter.id) + 1;
    if (tomeNumber < 1) return null;
    return { tomeNumber, chapterInTome, title: activeTome?.title || `Tome ${tomeNumber}` };
  }, [activeChapter.id, activeChapter.tomeId, story.tomes, story.chapters, tomesById, activeTome]);

  useEffect(() => {
    if (!isOwnStory && !currentlyReading.includes(story.id) && !completedStories.includes(story.id)) {
      onToggleCurrentlyReading(story.id);
    }
  }, [story.id]);

  // Load sound engine
  useEffect(() => {
    soundSynthRef.current = new WebAudioSoundSynth();
    return () => {
      soundSynthRef.current?.stop();
      spatialRef.current?.stop();
      spatialRef.current = null;
      if (audioElRef.current) { audioElRef.current.pause(); audioElRef.current = null; }
    };
  }, []);

  // Ambiance sonore : vrai audio (Mixkit) si dispo, sinon synthèse. On coupe
  // toujours les sources avant de (re)démarrer. Si la spatialisation 3D est
  // active, le son réel est routé dans Web Audio (HRTF) pour tourner autour de
  // l'auditeur — immersion totale au casque.
  useEffect(() => {
    soundSynthRef.current?.stop();
    spatialRef.current?.stop();
    spatialRef.current = null;
    if (audioElRef.current) {
      const old = audioElRef.current;
      // Detache l'ancienne source : un onerror tardif ne doit plus relancer son ambiance.
      old.onerror = null;
      old.pause();
      old.src = '';
      audioElRef.current = null;
    }

    if (activeSoundscape === 'none') return;

    const url = REAL_SOUND_URLS[activeSoundscape];
    if (url) {
      const a = new Audio();
      // crossOrigin AVANT le src : indispensable pour router le flux dans Web
      // Audio sans le « tainter » (Mixkit renvoie Access-Control-Allow-Origin).
      a.crossOrigin = 'anonymous';
      a.loop = true;
      a.src = url;
      const fallbackToSynth = () => {
        // Ambiance deja quittee : ne rien toucher (spatialRef appartient a la nouvelle source).
        if (audioElRef.current !== a) return;
        spatialRef.current?.stop();
        spatialRef.current = null;
        audioElRef.current = null;
        soundSynthRef.current?.start(activeSoundscape, soundVolume);
      };
      a.onerror = fallbackToSynth;
      if (spatialAudioOn) {
        const handle = spatializeElement(a, soundVolume);
        if (handle) { spatialRef.current = handle; a.volume = 1; }
        else a.volume = soundVolume; // navigateur sans Web Audio → stéréo simple
      } else {
        a.volume = soundVolume;
      }
      a.play().catch(fallbackToSynth); // hors-ligne / lecture refusée → synthèse
      audioElRef.current = a;
    } else {
      soundSynthRef.current?.start(activeSoundscape, soundVolume);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSoundscape, spatialAudioOn]);

  // Volume : appliqué à la source active (graphe spatial, élément, ou synthé).
  useEffect(() => {
    if (spatialRef.current) spatialRef.current.setVolume(soundVolume);
    else if (audioElRef.current) audioElRef.current.volume = soundVolume;
    soundSynthRef.current?.setVolume(soundVolume);
  }, [soundVolume]);

  // Marque le chapitre lu + (au CHANGEMENT de chapitre seulement) remonte en
  // haut. Au tout premier affichage, on NE remonte PAS : l'effet de reprise
  // ci-dessous restaure la position sauvegardée.
  const firstChapterEffectRef = useRef(true);
  useEffect(() => {
    if (activeChapter) {
      const visitedId = activeChapter.id;
      setVisitedChapters((prev) => (prev.includes(visitedId) ? prev : [...prev, visitedId]));
    }
    if (activeChapter && !isOwnStory) {
      onMarkChapterRead(story.id, activeChapter.id);
      // NB : on NE marque PLUS le récit « terminé » juste parce qu'on AFFICHE le
      // dernier chapitre (sinon un livre d'un seul chapitre passait a 100 % /
      // termine des l'ouverture). La completion se fait dans le suivi de scroll
      // ci-dessous, uniquement quand on a REELLEMENT lu jusqu'a la fin.
    }

    setActiveParagraphIndex(0);
    if (firstChapterEffectRef.current) {
      firstChapterEffectRef.current = false;
    } else {
      const el = getScrollParent(readerRootRef.current);
      if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [activeChapterIndex, story.id]);

  // Fleche « revenir en haut » : visible des qu'on a defile plus d'un ecran.
  const [showScrollTop, setShowScrollTop] = useState(false);
  useEffect(() => {
    // Le conteneur qui defile n'est connu qu'une fois le chapitre affiche : on
    // ecoute donc TOUS les defilements (phase de capture) et on relit la
    // position a chaque fois, au lieu de figer le conteneur au montage.
    let frame = 0;
    const measure = () => {
      frame = 0;
      const scroller = getScrollParent(readerRootRef.current);
      const y = scroller ? scroller.scrollTop : window.scrollY;
      setShowScrollTop(y > window.innerHeight * 0.8);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(measure); };
    measure();
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      if (frame) cancelAnimationFrame(frame);
    };
  }, [activeChapterIndex, story.id]);
  const scrollReaderToTop = () => {
    const el = getScrollParent(readerRootRef.current);
    if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Suivi + reprise de la position de défilement réelle pour CE récit.
  const chapterIdxRef = useRef(activeChapterIndex);
  useEffect(() => { chapterIdxRef.current = activeChapterIndex; }, [activeChapterIndex]);

  // ── Progression basée sur les PARAGRAPHES ──
  // Nombre de paragraphes par chapitre + cumul : le pourcentage reflète les
  // paragraphes réellement lus (et non les pixels de défilement), et la reprise
  // se fait au paragraphe exact où l'on s'était arrêté.
  const paraMeta = React.useMemo(
    () => buildParaMeta((story.chapters || []).map((ch) => contentToParagraphs(ch.content || '').length)),
    [story.id, story.chapters],
  );
  const paraMetaRef = useRef(paraMeta);
  useEffect(() => { paraMetaRef.current = paraMeta; }, [paraMeta]);

  // Index du paragraphe actuellement en tête de la zone de lecture. MESURE
  // DIRECTE et synchrone : le dernier paragraphe dont le haut est passé
  // au-dessus d'une ligne d'ancrage à ~33 % de la hauteur visible.
  // getBoundingClientRect() est relatif au VIEWPORT → fonctionne que le
  // défilement se fasse sur la fenêtre OU sur un conteneur interne (c'était la
  // faille : selon le cas, l'ancienne détection s'attachait au mauvais élément
  // et l'index restait bloqué à 0). Insensible aux en-têtes de taille variable.
  const lastParaRef = useRef(0);
  const getCurrentParagraphIndex = (): number => {
    // On cible l'article du chapitre AFFICHE directement dans le DOM (pas via une
    // closure sur activeChapter, qui pouvait être périmée dans le gestionnaire de
    // défilement). -1 = mesure impossible (l'appelant utilisera un repli).
    const article = document.querySelector('[id^="chapter-content-"]');
    const nodes = article ? article.querySelectorAll('[data-paragraph-index]') : null;
    if (!nodes || !nodes.length) return -1;
    const anchorY = Math.max(70, (window.innerHeight || 800) * 0.33);
    let idx = 0;
    let anyAbove = false;
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i] as HTMLElement;
      if (el.getBoundingClientRect().top <= anchorY) { idx = i; anyAbove = true; }
      else break;
    }
    lastParaRef.current = idx;
    // Si AUCUN paragraphe n'est encore au-dessus de l'ancre alors qu'on a défilé,
    // c'est qu'on est tout en haut → 0 est correct ; sinon on renvoie l'index.
    return anyAbove ? idx : 0;
  };

  // Replace le paragraphe d'index donné près du haut de la zone de lecture.
  // scrollIntoView cible automatiquement le bon conteneur défilable (fenêtre
  // OU div interne), puis on compense l'en-tête pour ne pas le masquer.
  const scrollToParagraph = (idx: number): boolean => {
    if (idx <= 0) return false;
    const node = document.getElementById(`p-idx-${idx}`);
    if (!node) return false;
    node.scrollIntoView({ block: 'start', behavior: 'auto' });
    const scroller = getScrollParent(readerRootRef.current);
    if (scroller) scroller.scrollBy(0, -80); else window.scrollBy(0, -80);
    lastParaRef.current = idx;
    return true;
  };

  // ── Synchronisation SERVEUR de la position de reprise (multi-appareils) ──
  // Envoi débouncé (4 s) du chapitre courant + % de défilement vers
  // /api/chapters/:id/progress (table ReadingProgress, jusqu'ici jamais
  // alimentée par le client). Silencieux hors-ligne : la position locale reste.
  const progressSyncRef = useRef<{ chapterId: string; percent: number; paragraphIndex: number } | null>(null);
  const progressSyncTimerRef = useRef<any>(null);
  const flushProgressSync = React.useCallback(() => {
    const p = progressSyncRef.current;
    progressSyncRef.current = null;
    if (progressSyncTimerRef.current) { clearTimeout(progressSyncTimerRef.current); progressSyncTimerRef.current = null; }
    if (!p || !p.chapterId || p.chapterId === '__empty__') return;
    fetch(`/api/chapters/${p.chapterId}/progress`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ progressPercent: p.percent, paragraphIndex: p.paragraphIndex }),
    }).catch(() => { /* hors-ligne : la position locale suffit en attendant */ });
  }, []);
  const scheduleProgressSync = React.useCallback(() => {
    if (progressSyncTimerRef.current) return;
    progressSyncTimerRef.current = setTimeout(() => {
      progressSyncTimerRef.current = null;
      flushProgressSync();
    }, 4000);
  }, [flushProgressSync]);
  // Flush au démontage (fermeture du livre) pour ne pas perdre la dernière position.
  useEffect(() => () => { flushProgressSync(); }, [flushProgressSync]);
  // … et à la fermeture d'onglet / mise en arrière-plan (le cleanup React ne
  // s'exécute pas lors d'un kill) : fetch keepalive, le navigateur termine
  // l'envoi même une fois la page fermée.
  useEffect(() => {
    const flushKeepalive = () => {
      const p = progressSyncRef.current;
      if (!p || !p.chapterId || p.chapterId === '__empty__') return;
      progressSyncRef.current = null;
      try {
        fetch(`/api/chapters/${p.chapterId}/progress`, {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ progressPercent: p.percent, paragraphIndex: p.paragraphIndex }),
          keepalive: true,
        }).catch(() => {});
      } catch { /* ignore */ }
    };
    const onHide = () => { if (document.visibilityState === 'hidden') flushKeepalive(); };
    window.addEventListener('pagehide', flushKeepalive);
    document.addEventListener('visibilitychange', onHide);
    // NATIF (Capacitor) : dans l'APK, `pagehide`/`visibilitychange` ne se
    // déclenchent pas toujours quand l'utilisateur bascule/ferme l'app -> on
    // ecoute l'evenement FIABLE de passage en arriere-plan pour synchroniser la
    // position AVANT que le systeme ne tue l'app (sinon la progression est
    // perdue apres une reinstallation).
    let appStateHandle: { remove: () => void } | null = null;
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) flushKeepalive();
      }).then((h) => { appStateHandle = h; }).catch(() => {});
    }
    return () => {
      window.removeEventListener('pagehide', flushKeepalive);
      document.removeEventListener('visibilitychange', onHide);
      appStateHandle?.remove();
    };
  }, []);
  // Chapitres REELLEMENT lus (defilement >= 95 % OU temps de lecture suffisant)
  // pendant cette session : evite de re-signaler le meme chapitre en boucle.
  const fullyReadRef = useRef<Set<string>>(new Set());
  // Rappel parent lu via ref : les effets a dependance [story.id] gardaient
  // sinon la PREMIERE version du callback (etat parent fige).
  const onChapterFullyReadRef = useRef(onChapterFullyRead);
  onChapterFullyReadRef.current = onChapterFullyRead;
  const markChapterFullyRead = (chId: string) => {
    if (isOwnStory || fullyReadRef.current.has(chId)) return;
    fullyReadRef.current.add(chId);
    onChapterFullyReadRef.current(story.id, chId);
  };
  // Récit « terminé » : marqué UNE seule fois. Garde partagée (ref) entre le
  // suivi au défilement (95 % du dernier chapitre) ET le repli des chapitres
  // courts non défilables — sinon un livre tenant entièrement à l'écran (récit
  // d'un seul chapitre, ou dernier chapitre court) n'atteignait jamais 95 % et
  // restait indéfiniment « en cours de lecture ». `currentlyReading` lu via ref
  // pour éviter une valeur figée dans les effets à dépendance [story.id].
  const completionMarkedRef = useRef(false);
  const currentlyReadingRef = useRef(currentlyReading);
  currentlyReadingRef.current = currentlyReading;
  useEffect(() => {
    completionMarkedRef.current = completedStories.includes(story.id);
  }, [story.id, completedStories]);
  const markStoryCompletedIfLast = (chapterIdx: number) => {
    if (isOwnStory || completionMarkedRef.current) return;
    if (chapterIdx !== story.chapters.length - 1) return;
    completionMarkedRef.current = true;
    onToggleCompletedStories(story.id);
    if (currentlyReadingRef.current.includes(story.id)) onToggleCurrentlyReading(story.id);
    // Télémétrie (Phase 0) : complétion réelle du récit.
    trackEvent('complete', story.id, { chapterId: story.chapters?.[chapterIdx]?.id, payload: { chapterIndex: chapterIdx } });
  };

  // ── TÉLÉMÉTRIE DE LECTURE (Phase 0) ────────────────────────────────────────
  // On mesure, par chapitre : temps réel passé (dwell), progression maximale
  // atteinte et vitesse (wpm). Ces signaux honnêtes alimenteront le StoryScore.
  const readStartTsRef = useRef<number>(Date.now());
  const maxChapterRatioRef = useRef<number>(0);
  const lastProgressEmitRef = useRef<number>(0);
  const emitReadEnd = (chIdx: number) => {
    if (isOwnStory) return; // pas de télémétrie sur ses propres récits
    const ch = story.chapters?.[chIdx];
    if (!ch || ch.id === '__empty__') return;
    const dwellMs = Math.min(30 * 60 * 1000, Date.now() - readStartTsRef.current); // borné à 30 min (anti-idle)
    const maxRatio = maxChapterRatioRef.current;
    // Chapitre quitte apres en avoir parcouru l'essentiel : il compte comme lu.
    if (maxRatio >= CHAPTER_READ_RATIO) markChapterFullyRead(ch.id);
    if (dwellMs < 1500 && maxRatio < 0.02) return; // ouverture fugace : on ignore
    const words = Math.round(plainFromHtml(ch.content || '').length / 5);
    const minutes = dwellMs / 60000;
    const wpm = minutes > 0.05 ? Math.round((words * maxRatio) / minutes) : 0;
    trackEvent('read_end', story.id, {
      chapterId: ch.id,
      payload: { percent: Math.round(maxRatio * 100), dwellMs: Math.round(dwellMs), wpm, chapterIndex: chIdx },
    });
  };
  useEffect(() => {
    if (isOwnStory) return;
    const ch = story.chapters?.[activeChapterIndex];
    readStartTsRef.current = Date.now();
    maxChapterRatioRef.current = 0;
    lastProgressEmitRef.current = 0;
    if (ch && ch.id !== '__empty__') {
      trackEvent('read_start', story.id, { chapterId: ch.id, payload: { chapterIndex: activeChapterIndex } });
    }
    const idxAtEnter = activeChapterIndex;
    return () => { emitReadEnd(idxAtEnter); flushEvents(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChapterIndex, story.id]);
  useEffect(() => {
    // Le conteneur réellement défilé pour la lecture (sinon la fenêtre/page).
    const getScroller = (): HTMLElement | null => getScrollParent(readerRootRef.current);

    // Ratio de progression (0..1) DANS le chapitre courant, calculé sur le bon
    // conteneur : on ne devine plus, on mesure le défileur de lecture lui-même.
    const computeRatio = (): number => {
      const el = getScroller();
      if (el) {
        const max = el.scrollHeight - el.clientHeight;
        return max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0;
      }
      const docMax = document.documentElement.scrollHeight - window.innerHeight;
      return docMax > 0 ? Math.min(1, Math.max(0, window.scrollY / docMax)) : 0;
    };

    let restoring = false;
    let timer: any = null;
    // Timers de restauration LOCALE : collectés pour être annulés au démontage.
    // Sans cela, fermer le livre en moins de ~700 ms laissait un `apply()`
    // s'exécuter APRÈS démontage et défiler l'écran suivant (accueil/biblio)
    // vers une position arbitraire (saut visible et déroutant).
    const restoreTimers: any[] = [];
    // On accepte TOUS les evenements de defilement : le pourcentage et la
    // position sont mesures a partir des positions des paragraphes du lecteur
    // (relatives au viewport), donc un defilement d'un autre element ne les
    // fausse pas — inutile de deviner « le bon » conteneur (source de bugs).
    const onScroll = () => {
      if (restoring) return;
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        const ratio = computeRatio(); // ratio de défilement du chapitre (fiable)
        const meta = paraMetaRef.current;
        const chapParaCount = meta.counts[chapterIdxRef.current] || 1;
        // Paragraphe courant : mesure DIRECTE par position (précise). Si elle
        // n'aboutit pas (-1) OU renvoie 0 alors qu'on a nettement défilé
        // (ratio > 2 %), REPLI sur une estimation depuis le ratio de défilement
        // du chapitre — le pourcentage bouge alors TOUJOURS, quel que soit
        // l'environnement (c'est le ratio qui pilotait déjà la reprise).
        const posPara = getCurrentParagraphIndex();
        const ratioPara = Math.min(chapParaCount - 1, Math.floor(ratio * chapParaCount));
        const curPara = posPara > 0 ? posPara : (ratio > 0.02 ? ratioPara : 0);
        // Pourcentage sur les PARAGRAPHES : (paragraphes des chapitres précédents
        // + paragraphe courant) / total des paragraphes du livre.
        const percent = bookPercentFromParagraph(meta, chapterIdxRef.current, curPara);
        // On sauvegarde la position de reprise AU PARAGRAPHE (y compris auteur).
        saveBookProgress(currentUser.id, story.id, { chapterIndex: chapterIdxRef.current, scrollRatio: ratio, percent, paragraphIndex: curPara });
        // … et on programme l'envoi (débouncé) au serveur de la position DANS le
        // chapitre (fraction de paragraphes) pour reprendre au paragraphe près
        // sur n'importe quel appareil.
        const curCh = story.chapters[chapterIdxRef.current];
        if (curCh && curCh.id !== '__empty__') {
          progressSyncRef.current = { chapterId: curCh.id, percent: chapterParaFraction(curPara, chapParaCount), paragraphIndex: curPara };
          scheduleProgressSync();
        }

        // Télémétrie (Phase 0) : progression max du chapitre + read_progress
        // débité (au plus 1 event / 10 s) pour ne pas inonder le journal.
        if (!isOwnStory && curCh && curCh.id !== '__empty__') {
          if (ratio > maxChapterRatioRef.current) maxChapterRatioRef.current = ratio;
          const nowTs = Date.now();
          if (nowTs - lastProgressEmitRef.current > 10000) {
            lastProgressEmitRef.current = nowTs;
            trackEvent('read_progress', story.id, {
              chapterId: curCh.id,
              payload: { percent: Math.round(ratio * 100), paragraph: curPara, chapterIndex: chapterIdxRef.current },
            });
          }
        }

        // Chapitre courant REELLEMENT lu : defile jusqu'au bout (>= 90 %).
        // C'est ICI (et non a l'ouverture) qu'un chapitre compte comme lu, ce
        // qui fait progresser le pourcentage de lecture de maniere fidele.
        // Fin du TEXTE atteinte (dernier paragraphe) ou bas de page : le ratio seul
        // incluait les cartes du bas (auteur, commentaires) et n'était presque
        // jamais atteint, d'où des chapitres lus restés « Non lu ».
        const reachedLastPara = chapParaCount > 1 && posPara >= chapParaCount - 1;
        if (ratio >= CHAPTER_READ_RATIO || reachedLastPara) {
          const ch = story.chapters[chapterIdxRef.current];
          if (ch) markChapterFullyRead(ch.id);
          // Completion REELLE : dernier chapitre lu jusqu'a la fin (>= 95 %).
          markStoryCompletedIfLast(chapterIdxRef.current);
        }
      }, 250);
    };
    // Capture-phase sur document : capte le scroll quel que soit le conteneur,
    // mais on filtre ensuite pour ne garder que le défileur de lecture.
    document.addEventListener('scroll', onScroll, true);

    // Reprise de la position au premier affichage de ce livre. On ré-applique
    // plusieurs fois pour absorber le rendu progressif (images, polices) afin
    // d'atterrir EXACTEMENT là où l'on s'était arrêté.
    // Re-schedule after effect cleanup (React StrictMode cancels the first timers).
    {
      const saved = getBookProgress(currentUser.id, story.id);
      const hasPara = saved && typeof saved.paragraphIndex === 'number' && saved.paragraphIndex > 0;
      // Un AUTRE chapitre choisi dans le sommaire : on l'ouvre en haut, la
      // position sauvegardée concerne un autre chapitre.
      const otherChapter = saved && typeof initialChapterIndex === 'number' && initialChapterIndex !== saved.chapterIndex;
      if (saved && !otherChapter && (hasPara || saved.scrollRatio > 0.01)) {
        restoring = true;
        const apply = () => {
          // Reprise AU PARAGRAPHE si connu ; repli sur l'ancien ratio de pixels.
          if (hasPara && scrollToParagraph(saved.paragraphIndex as number)) return;
          const el = getScroller();
          if (el) {
            const max = el.scrollHeight - el.clientHeight;
            if (max > 0) el.scrollTo({ top: max * saved.scrollRatio, behavior: 'auto' });
          } else {
            const wmax = document.documentElement.scrollHeight - window.innerHeight;
            if (wmax > 0) window.scrollTo({ top: wmax * saved.scrollRatio, behavior: 'auto' });
          }
        };
        [120, 350, 700].forEach((d) => restoreTimers.push(setTimeout(apply, d)));
        // Fin de la fenêtre de restauration : on rend la main au suivi réel.
        restoreTimers.push(setTimeout(() => { restoring = false; }, 850));
      }
    }
    return () => {
      document.removeEventListener('scroll', onScroll, true);
      if (timer) clearTimeout(timer);
      restoreTimers.forEach((t) => clearTimeout(t));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.id]);

  // Repli pour les chapitres COURTS qui tiennent entierement a l'ecran : aucun
  // defilement n'est possible, donc le seuil des 95 % ci-dessus ne se declenche
  // jamais. On les compte comme lus apres un temps de lecture raisonnable.
  useEffect(() => {
    if (isOwnStory || !activeChapter) return;
    const chId = activeChapter.id;
    if (fullyReadRef.current.has(chId)) return;
    const t = setTimeout(() => {
      const el = getScrollParent(readerRootRef.current);
      const scrollable = el
        ? el.scrollHeight - el.clientHeight > 24
        : document.documentElement.scrollHeight - window.innerHeight > 24;
      if (!scrollable) {
        markChapterFullyRead(chId);
        // Livre tenant entierement a l'ecran : le seuil 95 % ne se declenche
        // jamais. Si c'est le DERNIER chapitre, on marque quand meme le recit
        // termine (sinon il reste bloque « en cours de lecture »).
        markStoryCompletedIfLast(activeChapterIndex);
      }
    }, 8000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChapterIndex, story.id]);

  // ── REPRISE MULTI-APPAREILS ──
  // Aucune progression LOCALE pour ce livre (nouvel appareil, réinstallation,
  // PWA vs app) ? On récupère la position SERVEUR (chapitre + % de défilement)
  // et on s'y replace — à la ligne près. Le local, plus précis et plus frais,
  // garde toujours la priorité quand il existe.
  useEffect(() => {
    // Chapitre choisi explicitement sur la fiche d'œuvre : il prime sur toute
    // reprise (locale ou serveur) — sinon on renverrait le lecteur ailleurs.
    if (typeof initialChapterIndex === 'number') return;
    if (getBookProgress(currentUser.id, story.id)) return; // le local prime
    let cancelled = false;
    const timers: any[] = [];
    (async () => {
      try {
        const res = await fetch(`/api/me/progress/${encodeURIComponent(story.id)}`, { headers: authHeaders() });
        if (!res.ok || cancelled) return;
        const sp = await res.json();
        if (!sp || !sp.chapterId) return;
        // ANTI-COURSE : si l'utilisateur a commencé à lire pendant la requête
        // (le onScroll a déjà écrit une progression locale), on abandonne — le
        // replacer maintenant provoquerait un saut brutal en pleine lecture.
        if (cancelled || getBookProgress(currentUser.id, story.id)) return;
        const idx = story.chapters.findIndex((c) => c.id === sp.chapterId);
        if (idx < 0) return;
        const ratio = Math.min(1, Math.max(0, (Number(sp.progressPercent) || 0) / 100));
        // Le serveur stocke une fraction de paragraphes DANS le chapitre : on la
        // reconvertit en index de paragraphe pour reprendre au paragraphe près.
        const meta = paraMetaRef.current;
        const chapParaCount = meta.counts[idx] || 1;
        const targetPara = Number.isInteger(sp.paragraphIndex) && sp.paragraphIndex >= 0 ? Math.min(chapParaCount - 1, sp.paragraphIndex) : paragraphFromChapterFraction(ratio, chapParaCount);
        const percent = bookPercentFromParagraph(meta, idx, targetPara);
        // On écrit la position serveur dans le stockage local : les prochaines
        // ouvertures passeront par le chemin de reprise habituel.
        saveBookProgress(currentUser.id, story.id, { chapterIndex: idx, scrollRatio: ratio, percent, paragraphIndex: targetPara });
        setActiveChapterIndex(idx);
        if (targetPara > 0 || ratio > 0.01) {
          // Ré-application en plusieurs passes (rendu progressif du chapitre),
          // comme la restauration locale — timers NETTOYÉS au démontage pour ne
          // pas défiler un autre écran après fermeture du livre.
          const apply = () => {
            if (cancelled) return;
            // Reprise AU PARAGRAPHE si possible ; repli sur l'ancien ratio pixels.
            if (targetPara > 0 && scrollToParagraph(targetPara)) return;
            const el = getScrollParent(readerRootRef.current);
            if (el) {
              const max = el.scrollHeight - el.clientHeight;
              if (max > 0) el.scrollTo({ top: max * ratio, behavior: 'auto' });
            } else {
              const wmax = document.documentElement.scrollHeight - window.innerHeight;
              if (wmax > 0) window.scrollTo({ top: wmax * ratio, behavior: 'auto' });
            }
          };
          [300, 700, 1200].forEach((d) => timers.push(setTimeout(apply, d)));
        }
      } catch { /* hors-ligne : on démarre simplement au début */ }
    })();
    return () => { cancelled = true; timers.forEach((t) => clearTimeout(t)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.id]);

  // Save quotes synchronize (clé scopée par utilisateur)
  useEffect(() => {
    localStorage.setItem(quotesStorageKey, JSON.stringify(savedQuotes));
  }, [savedQuotes, quotesStorageKey]);

  // Références pour gérer le défilement fluide sans conflit avec l'écouteur de scroll
  const isClickScrollingRef = useRef<boolean>(false);
  const clickScrollTimeoutRef = useRef<any>(null);

  // Gérer la sélection manuelle de paragraphe (click)
  const handleParagraphSelect = (pIdx: number) => {
    if (!paragraphFeaturesOff) setToolsIdx((cur) => (cur === pIdx ? null : pIdx));
    setActiveParagraphIndex(pIdx);
    // Livre audio : taper un paragraphe déplace le point de lecture vocale ; si
    // la narration est en cours, elle reprend depuis ce paragraphe.
    speakIdxRef.current = pIdx;
    if (speakingRef.current) speakFrom(pIdx);

    if (clickScrollTimeoutRef.current) {
      clearTimeout(clickScrollTimeoutRef.current);
    }
    isClickScrollingRef.current = true;
    
    const el = document.getElementById(`p-idx-${pIdx}`);
    if (el) {
      const rect = el.getBoundingClientRect();
      const targetY = window.innerHeight * 0.35; // Position cible à 35% de la hauteur de l'écran
      const scroller = getScrollParent(readerRootRef.current);
      if (scroller) {
        scroller.scrollTo({ top: scroller.scrollTop + rect.top - targetY, behavior: 'smooth' });
      } else {
        window.scrollTo({ top: window.scrollY + rect.top - targetY, behavior: 'smooth' });
      }
    }

    clickScrollTimeoutRef.current = setTimeout(() => {
      isClickScrollingRef.current = false;
    }, 1000); // Temps suffisant pour la fin de la transition de scroll
  };

  // ─────────────────────────────────────────────────────────────────────────
  // « LIVRE AUDIO » : lecture vocale du chapitre, paragraphe par paragraphe.
  // Le paragraphe lu est surligné (activeParagraphIndex) et amené à l'écran.
  // La lecture enchaîne les paragraphes puis passe au chapitre suivant.
  // ─────────────────────────────────────────────────────────────────────────
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const speakingRef = useRef<boolean>(false);   // true tant que la lecture audio tourne
  const speakIdxRef = useRef<number>(0);          // dernier paragraphe lu (reprise)
  const speakSessionRef = useRef<number>(0);      // invalide les rappels d'une lecture précédente
  const frVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const speechRateRef = useRef<number>(speechRate);
  useEffect(() => { speechRateRef.current = speechRate; setPremiumRate(speechRate); }, [speechRate]);
  const premiumVoiceRef = useRef<PremiumVoiceChoice>(premiumVoice);
  useEffect(() => { premiumVoiceRef.current = premiumVoice; }, [premiumVoice]);
  const [isNarratorOpen, setIsNarratorOpen] = useState(false);
  const storyLangNorm = normalizeStoryLanguage(story.language);
  const narratorSampleLang = ['fr', 'en'].includes(storyLangNorm) ? storyLangNorm : (i18nInstance.language || 'fr');
  // Etat honnete du narrateur pour le chapitre affiche (carte audio).
  type NarratorStatus = { kind: 'checking' | 'premium' | 'pending' | 'standard' | 'uncovered'; voice?: string };
  const [narratorStatus, setNarratorStatus] = useState<NarratorStatus>({ kind: 'checking' });
  useEffect(() => {
    const chId = activeChapter?.id;
    if (!chId || !shouldTryPremium(premiumVoice, storyLangNorm, Boolean(translatedText))) {
      setNarratorStatus({ kind: premiumVoice === 'standard' || !chId ? 'standard' : 'uncovered' });
      return;
    }
    let alive = true;
    setNarratorStatus({ kind: 'checking' });
    const paraCount = contentToParagraphs(activeChapter.content || '').length;
    fetchPremiumAudio(chId, premiumVoice).then((info) => {
      if (!alive) return;
      const mode = choosePlaybackMode(premiumVoice, info, paraCount);
      if (mode === 'premium') {
        setNarratorStatus({ kind: 'premium', voice: info?.voice || premiumVoice });
        if (info?.url) preloadPremium(info.url); // demarrage immediat au clic
        return;
      }
      if (mode === 'fallback-pending') {
        // Le lecteur attend ce narrateur : la generation de ce chapitre passe en priorite.
        requestPremiumAudio(chId, premiumVoice);
        setNarratorStatus({ kind: 'pending', voice: premiumVoice });
        return;
      }
      setNarratorStatus({ kind: 'standard' });
    });
    // Chapitre suivant interroge d'avance : l'enchainement decide sans attendre.
    const nextId = story.chapters?.[activeChapterIndex + 1]?.id;
    if (nextId) fetchPremiumAudio(nextId, premiumVoice);
    return () => { alive = false; };
  }, [activeChapter?.id, premiumVoice, storyLangNorm, translatedText]);
  // Coupe TOUTE lecture vocale : synthese paragraphe par paragraphe ET audio premium.
  // keepPrefetched : au demarrage, on garde la pre-synthese du premier paragraphe.
  const cancelSpeech = (keepPrefetched = false) => { stopPremium(); ttsCancel(keepPrefetched); };
  const voiceGenderRef = useRef<VoiceGender>(voiceGender);
  useEffect(() => { voiceGenderRef.current = voiceGender; }, [voiceGender]);
  // Voix neuronale « premium » (ElevenLabs) disponible cote serveur ?
  const [neuralReady, setNeuralReady] = useState<boolean>(false);
  const neuralReadyRef = useRef<boolean>(false);
  useEffect(() => { neuralReadyRef.current = neuralReady; }, [neuralReady]);
  const googleVoiceRef = useRef<boolean>(false);
  const piperFailToastRef = useRef<boolean>(false);
  useEffect(() => { loadFeatures().then((f) => { googleVoiceRef.current = f.googleVoice; }).catch(() => {}); }, []);

  useEffect(() => {
    if (!ttsSupported()) return;
    loadVoices().then((vs) => { frVoiceRef.current = pickFrenchVoice(vs); }).catch(() => {});
    // Sonde la voix neuronale (repli natif si indisponible).
    neuralTtsAvailable().then(setNeuralReady).catch(() => {});
  }, []);

  // Diagnostic visible (Parametres > Lecture) : delai du premier son, silences.
  const diagGapShownRef = useRef(0);
  useEffect(() => {
    onAudioDiag((r, kind) => {
      if (!getAudioDiagEnabled()) return;
      if (kind === 'start') { diagGapShownRef.current = 0; showToast(formatAudioDiag(r)); return; }
      if (r.maxGapMs >= DIAG_GAP_TOAST_MS && r.maxGapMs > diagGapShownRef.current * 1.5) {
        diagGapShownRef.current = r.maxGapMs;
        showToast(formatAudioDiag(r));
      }
    });
    return () => onAudioDiag(null);
  }, []);
  useEffect(() => { try { localStorage.setItem('plume.audio.enabled', audiobookEnabled ? '1' : '0'); } catch { /* plein */ } }, [audiobookEnabled]);

  const stopAudiobook = () => {
    speakingRef.current = false;
    cancelSpeech();
    setIsSpeaking(false);
  };

  // Synthèse en échec : on coupe et on prévient, sans avancer dans le livre.
  const failAudiobook = () => {
    stopAudiobook();
    showToast(t('toast.audioFailed'), 'error');
  };

  const speakFrom = (startIdx: number) => {
    if (!ttsSupported() && !neuralReadyRef.current) return;
    cancelSpeech(true);
    speakingRef.current = true;
    setIsSpeaking(true);
    // Jeton de session : les rappels d'une lecture annulée (ttsCancel émet
    // « interrupted ») ne doivent ni avancer ni déclencher d'erreur.
    const session = ++speakSessionRef.current;
    const alive = () => speakingRef.current && speakSessionRef.current === session;
    // Fin de chapitre : on enchaîne sur le suivant s'il existe, sinon on s'arrête.
    const nextChapter = () => {
      const nextCh = chapterIdxRef.current + 1;
      if (nextCh < (story.chapters?.length || 0)) {
        setTimeout(() => { if (alive()) setActiveChapterIndex(nextCh); }, UI_FOLLOW_DELAY_MS);
        // Enchainement IMMEDIAT (texte deja connu, 1res phrases pre-synthetisees) :
        // l'affichage du nouveau chapitre suit sans retarder la voix.
        chapterIdxRef.current = nextCh;
        speakIdxRef.current = 0;
        startChapter(0);
      } else {
        stopAudiobook();
      }
    };
    // Audio premium pre-genere s'il existe pour la voix choisie, sinon chaine habituelle.
    const startChapter = (i: number) => {
      if (!alive()) return;
      const curCh = story.chapters?.[chapterIdxRef.current];
      const voice = premiumVoiceRef.current;
      const translated = Boolean(curCh && getCachedTranslationRef.current(curCh.id));
      if (!curCh || !shouldTryPremium(voice, normalizeStoryLanguage(story.language), translated)) { speakOne(i); return; }
      const paraCount = contentToParagraphs(curCh.content || '').length;
      const lang = normalizeStoryLanguage(story.language);
      // Decision SYNCHRONE d'apres la disponibilite interrogee a l'ouverture du
      // chapitre ; aucun appel reseau bloquant avant le premier son.
      const run = (info: PremiumAudioInfo | null | undefined) => {
        if (!alive()) return;
        const plan = decideChapterStart({ voice, storyLang: lang, translated, info: info === undefined ? null : info, paragraphCount: paraCount });
        if (plan.kind !== 'premium') {
          // Pas encore enregistre : la carte audio l'explique ; voix standard en attendant (requete non attendue).
          if (plan.kind === 'speak' && plan.request) requestPremiumAudio(curCh.id, voice);
          speakOne(i);
          return;
        }
        playPremium({
          url: plan.url,
          offsets: plan.offsets,
          startIdx: i,
          rate: speechRateRef.current,
          onParagraph: (idx) => {
            if (!alive()) return;
            diagSoundStart('Premium');
            speakIdxRef.current = idx;
            setActiveParagraphIndex(idx);
            scrollToParagraph(idx);
          },
          onEnd: () => { if (alive()) nextChapter(); },
          // Fichier injoignable : on retombe sur la synthese habituelle.
          onError: () => { if (alive()) speakOne(speakIdxRef.current || i); },
        });
      };
      const known = peekPremiumAudio(curCh.id, voice);
      if (decideChapterStart({ voice, storyLang: lang, translated, info: known, paragraphCount: paraCount }).kind !== 'unknown') { run(known); return; }
      // Reponse encore en vol (clic tres rapide) : attente bornee, puis voix standard.
      withTimeout(fetchPremiumAudio(curCh.id, voice), PREMIUM_DECISION_TIMEOUT_MS, null).then(run);
    };
    const speakOne = (i: number) => {
      if (!alive()) return;
      // Mode traduit : on lit le texte traduit (si déjà chargé) avec une voix de la langue cible.
      const curCh = story.chapters?.[chapterIdxRef.current];
      const trCh = curCh ? getCachedTranslationRef.current(curCh.id) : null;
      const chapParas = contentToParagraphs(trCh?.content ?? curCh?.content ?? '');
      const voiceLang = normalizeStoryLanguage(trCh ? trCh.lang : story.language);
      const bcp47 = ({ fr: 'fr-FR', en: 'en-US', es: 'es-ES', pt: 'pt-PT', ar: 'ar-SA', de: 'de-DE' } as Record<string, string>)[voiceLang];
      if (i >= chapParas.length) { nextChapter(); return; }
      speakIdxRef.current = i;
      // Surlignage + defilement APRES le lancement de la voix (tache suivante) :
      // le rendu ne retarde pas l'enchainement audio entre paragraphes.
      setTimeout(() => {
        if (!alive() || speakIdxRef.current !== i) return;
        setActiveParagraphIndex(i);
        scrollToParagraph(i);
      }, UI_FOLLOW_DELAY_MS);
      const text = chapParas[i].text;
      // Passage suivant (paragraphe, ou 1er paragraphe du chapitre suivant) :
      // ses 1res phrases sont preparees pendant la lecture -> pas de silence.
      const nextChapter0 = story.chapters?.[chapterIdxRef.current + 1];
      const nextText = chapParas[i + 1]?.text ?? (nextChapter0 ? contentToParagraphs(nextChapter0.content || '')[0]?.text : undefined);
      const hasWords = /\p{L}/u.test(text);
      // Fin « instantanée » d'un passage non vide : la voix n'a pas parlé
      // (moteur absent, muet ou bloqué). On S'ARRÊTE au lieu d'enchaîner, sinon
      // tout le livre défile en quelques secondes et la progression saute.
      const guardedEnd = (startedAt: number) => () => {
        if (!alive()) return;
        if (hasWords && Date.now() - startedAt < MIN_SPEECH_DURATION_MS) { failAudiobook(); return; }
        speakOne(i + 1);
      };
      const nativeSpeak = () => speakText(text, {
        rate: speechRateRef.current,
        voice: voiceLang === 'fr' ? frVoiceRef.current : null,
        lang: voiceLang === 'fr' ? undefined : bcp47,
        onend: guardedEnd(Date.now()),
        onerror: () => { if (alive()) failAudiobook(); },
      });
      // Voix Piper sur l'appareil si elle est deja telechargee ; sinon voix du
      // telephone (et telechargement lance en arriere-plan si autorise).
      const deviceSpeak = () => {
        resolvePiperVoice(voiceLang, voiceGenderRef.current).then((piperVoice) => {
          if (!alive()) return;
          if (!piperVoice) { nativeSpeak(); return; }
          speakPiper(text, {
            piperVoice,
            rate: speechRateRef.current,
            nextText,
            onend: guardedEnd(Date.now()),
            onerror: () => { if (alive()) nativeSpeak(); },
          });
        }).catch(() => { if (alive()) nativeSpeak(); });
      };
      const serverSpeak = (onFail: () => void) => speakNeural(text, {
        rate: speechRateRef.current,
        storyLang: voiceLang,
        gender: voiceGenderRef.current,
        nextText,
        onend: guardedEnd(Date.now()),
        onerror: () => { if (alive()) onFail(); },
      });
      // Ordre : voix Google (quota genereux) > voix Piper deja telechargee
      // (gratuite, illimitee) > ElevenLabs (petit quota) > voix du telephone.
      if (neuralReadyRef.current && googleVoiceRef.current) {
        serverSpeak(deviceSpeak);
      } else {
        resolvePiperVoice(voiceLang, voiceGenderRef.current).then((piperVoice) => {
          if (!alive()) return;
          if (piperVoice) {
            speakPiper(text, {
              piperVoice,
              rate: speechRateRef.current,
              nextText,
              onend: guardedEnd(Date.now()),
              onerror: () => {
                if (!alive()) return;
                if (!piperFailToastRef.current) {
                  piperFailToastRef.current = true;
                  showToast(t('toast.piperFailed', { reason: getLastPiperError() || '?' }));
                }
                nativeSpeak();
              },
            });
          } else if (neuralReadyRef.current) {
            serverSpeak(nativeSpeak);
          } else {
            nativeSpeak();
          }
        }).catch(() => { if (alive()) (neuralReadyRef.current ? serverSpeak(nativeSpeak) : nativeSpeak()); });
      }
    };
    startChapter(startIdx);
  };

  const toggleAudiobook = () => {
    if (isSpeaking) {
      // Pause : on garde la position pour reprendre au même paragraphe.
      speakingRef.current = false;
      cancelSpeech();
      setIsSpeaking(false);
      return;
    }
    if (!ttsSupported() && !neuralReadyRef.current) {
      showToast(t('toast.ttsUnavailable'));
      return;
    }
    // DANS le geste utilisateur : on debloque la lecture audio pour la voix
    // neuronale (sinon play() apres le fetch est muet/bloque sur mobile).
    if (neuralReadyRef.current || piperSupported()) unlockNeuralAudio();
    diagStart();
    const from = speakIdxRef.current || activeParagraphIndex || 0;
    speakFrom(from);
  };

  // Arrêt de la synthèse quand on quitte le lecteur (démontage).
  useEffect(() => () => { speakingRef.current = false; cancelSpeech(); releasePreloaded(); }, []);

  // PRE-SYNTHESE Piper du paragraphe de depart, a l'ouverture du chapitre :
  // une seule par (chapitre, paragraphe, voix, vitesse), annulee si on quitte
  // (cancelSpeech au demontage). Le clic « Ecouter » trouve l'audio pret.
  const presynthKeyRef = useRef('');
  useEffect(() => {
    const chId = activeChapter?.id;
    if (!chId || isSpeaking || !audiobookEnabled || !piperSupported()) return;
    if (narratorStatus.kind === 'checking') return; // attendre la reponse premium
    const timer = setTimeout(() => {
      const trCh = getCachedTranslationRef.current(chId);
      const paras = contentToParagraphs(trCh?.content ?? activeChapter.content ?? '');
      const idx = Math.min(speakIdxRef.current || activeParagraphIndex || 0, Math.max(0, paras.length - 1));
      const text = paras[idx]?.text ?? '';
      const ok = shouldPreSynthesize({
        audiobookEnabled, isSpeaking: speakingRef.current, piperSupported: true,
        premiumReady: narratorStatus.kind === 'premium',
        serverFirst: neuralReadyRef.current && googleVoiceRef.current,
        text,
      });
      if (!ok) return;
      const lang = normalizeStoryLanguage(trCh ? trCh.lang : story.language);
      readyPiperVoice(lang, voiceGenderRef.current).then((v) => {
        if (!v || speakingRef.current) return;
        const key = `${chId}|${idx}|${v.key}|${speechRateRef.current}`;
        if (presynthKeyRef.current === key) return;
        presynthKeyRef.current = key;
        preloadPiperModel(v);
        // 1res phrases seulement : le clic trouve la 1re phrase prete.
        for (const s of splitForSpeech(text).slice(0, SENTENCE_LOOKAHEAD)) piperPrefetch(v, s, speechRateRef.current);
      }).catch(() => { /* pas de pre-synthese : demarrage normal */ });
    }, PRESYNTH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [activeChapter?.id, narratorStatus.kind, audiobookEnabled, isSpeaking, speechRate, voiceGender, translatedText]);
  // Si l'utilisateur DÉSACTIVE la fonctionnalité en cours de lecture, on coupe.
  useEffect(() => { if (!audiobookEnabled) stopAudiobook(); }, [audiobookEnabled]);

  // Synchroniser le paragraphe actif avec le défilement de l'écran — dans TOUS
  // les modes de lecture (plus seulement le mode cinéma). Le paragraphe en cours
  // de lecture (le plus proche de la ligne de mire) est ainsi mis en évidence et
  // suivi au défilement, que le mode cinéma soit actif ou non.
  useEffect(() => {
    const handleScroll = () => {
      if (isClickScrollingRef.current) return;

      const container = document.getElementById(`chapter-content-${activeChapter.id}`);
      if (!container) return;

      const paragraphEls = container.querySelectorAll('[data-paragraph-index]');
      if (!paragraphEls.length) return;

      const targetY = window.innerHeight * 0.35; // Concentre l'attention à 35% du haut

      let closestIdx = 0;
      let minDistance = Infinity;

      for (let i = 0; i < paragraphEls.length; i++) {
        const el = paragraphEls[i] as HTMLElement;
        const index = parseInt(el.getAttribute('data-paragraph-index') || '0', 10);
        const rect = el.getBoundingClientRect();

        // Si le paragraphe chevauche la ligne de mire, c'est celui que l'utilisateur lit
        if (rect.top <= targetY && rect.bottom >= targetY) {
          closestIdx = index;
          break;
        }

        // Sinon, on cherche le paragraphe dont le centre est le plus proche
        const elementCenter = (rect.top + rect.bottom) / 2;
        const distanceToTarget = Math.abs(elementCenter - targetY);
        
        if (distanceToTarget < minDistance) {
          minDistance = distanceToTarget;
          closestIdx = index;
        }
      }

      setActiveParagraphIndex(prev => prev === closestIdx ? prev : closestIdx);
    };

    // Synchronisation calée sur les frames (requestAnimationFrame) → fluide.
    // On écoute À LA FOIS `window` ET le conteneur défilant détecté : selon le
    // contexte, le défilement vient de l'un ou de l'autre. Le surlignage se base
    // sur des coordonnées écran (getBoundingClientRect), donc peu importe lequel
    // défile — l'essentiel est de capter l'événement.
    let rafId: number | null = null;
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        handleScroll();
      });
    };

    const scrollEl = getScrollParent(readerRootRef.current);
    const targets: Array<Window | HTMLElement> = [window];
    if (scrollEl && scrollEl !== (document.scrollingElement as any)) targets.push(scrollEl);
    targets.forEach((t) => t.addEventListener('scroll', onScroll, { passive: true } as any));
    handleScroll();

    return () => {
      targets.forEach((t) => t.removeEventListener('scroll', onScroll as any));
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (clickScrollTimeoutRef.current) clearTimeout(clickScrollTimeoutRef.current);
    };
  }, [activeChapter.id]);

  // Quand on active le mode cinéma, focaliser le paragraphe actif actuel
  useEffect(() => {
    if (isCinemaMode && activeParagraphIndex !== undefined) {
      const t = setTimeout(() => {
        handleParagraphSelect(activeParagraphIndex);
      }, 150);
      return () => clearTimeout(t);
    }
  }, [isCinemaMode]);

  // ── Progression dans le chapitre + temps restant ─────────────────────────
  const [chapterProgress, setChapterProgress] = useState(0);
  const chapterWords = React.useMemo(
    () => plainFromHtml(activeChapter?.content || '').split(/\s+/).filter(Boolean).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeChapter?.id, activeChapter?.content],
  );
  const chapterLeftMin = Math.ceil((chapterWords * (1 - chapterProgress)) / 230);
  useEffect(() => {
    // Écoute en phase de capture sur le document : capte le défilement quel que
    // soit le conteneur qui défile réellement (sinon la barre restait à 0 %).
    const onScroll = () => {
      const art = activeChapter ? document.getElementById(`chapter-content-${activeChapter.id}`) : null;
      if (!art) return;
      const r = art.getBoundingClientRect();
      const vh = window.innerHeight;
      const total = Math.max(1, r.height - vh * 0.5);
      setChapterProgress(Math.min(1, Math.max(0, (-r.top + vh * 0.25) / total)));
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
    return () => { document.removeEventListener('scroll', onScroll, { capture: true } as any); window.removeEventListener('resize', onScroll); };
  }, [activeChapter?.id]);

  // ── Défilement automatique (vitesse en mots/minute) ──────────────────────
  const [autoScrolling, setAutoScrolling] = useState(false);
  const toggleAutoScroll = () => setAutoScrolling((v) => !v);
  useEffect(() => {
    if (!autoScrolling || !activeChapter) return;
    const scroller = getScrollParent(readerRootRef.current);
    let raf = 0;
    let last = 0;
    let carry = 0;
    const step = (now: number) => {
      const art = document.getElementById(`chapter-content-${activeChapter.id}`);
      if (!last) last = now;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (art) {
        const pxPerWord = chapterWords > 0 ? art.scrollHeight / chapterWords : 4;
        carry += (prefs.autoScrollWpm / 60) * pxPerWord * dt;
        const px = Math.floor(carry);
        carry -= px;
        if (px > 0) { if (scroller) scroller.scrollBy(0, px); else window.scrollBy(0, px); }
        const r = art.getBoundingClientRect();
        if (r.bottom < window.innerHeight * 0.55) {
          if (prefs.autoScrollEnd === 'next' && activeChapterIndex < story.chapters.length - 1) {
            setActiveChapterIndex(activeChapterIndex + 1);
          } else {
            setAutoScrolling(false);
          }
          return;
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // Le lecteur reprend la main dès qu'il fait défiler lui-même.
    const stop = () => setAutoScrolling(false);
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchmove', stop, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchmove', stop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoScrolling, activeChapter?.id, prefs.autoScrollWpm, prefs.autoScrollEnd]);

  // ── Écran toujours allumé pendant la lecture (Wake Lock API) ─────────────
  useEffect(() => {
    if (!prefs.keepAwake) return;
    let lock: any = null;
    const request = async () => { try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* non supporté */ } };
    request();
    const onVis = () => { if (document.visibilityState === 'visible') request(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); try { lock?.release(); } catch { /* ignore */ } };
  }, [prefs.keepAwake]);

  // Charge les « j'aime » de passage du chapitre affiché.
  useEffect(() => {
    const chId = activeChapter?.id;
    if (!chId) return;
    let cancelled = false;
    fetch(`/api/passage-likes?chapterId=${encodeURIComponent(chId)}`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d || cancelled) return;
        const counts: Record<string, number> = {};
        Object.entries(d.counts || {}).forEach(([i, n]) => { counts[`${chId}_p_${i}`] = Number(n); });
        const mine: Record<string, boolean> = {};
        (d.mine || []).forEach((i: number) => { mine[`${chId}_p_${i}`] = true; });
        setPassageLikes(prev => ({ ...prev, ...counts }));
        setLikedPassagesMe(prev => ({ ...prev, ...mine }));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [activeChapter?.id]);

  useEffect(() => { setCommentParagraph(null); setToolsIdx(null); }, [activeChapter?.id]);

  // Notification de commentaire : une fois le bon chapitre affiché, on ouvre
  // les commentaires sur le paragraphe concerné, avec le champ de réponse du
  // commentaire visé, puis on le fait défiler jusqu'à lui et on le met en avant.
  const focusDoneRef = useRef(false);
  const [highlightCommentId, setHighlightCommentId] = useState<string | null>(null);
  useEffect(() => {
    if (!focusComment || focusDoneRef.current) return;
    if (activeChapter?.id !== focusComment.chapterId) return;
    const target = comments.find((c) => c.id === focusComment.commentId);
    const para = typeof target?.paragraphIndex === 'number' ? target.paragraphIndex
      : (typeof focusComment.paragraphIndex === 'number' ? focusComment.paragraphIndex : null);
    focusDoneRef.current = true;
    if (para !== null) setTimeout(() => { scrollToParagraph(para); }, 250);
    setCommentParagraph(para);
    setIsCommentsOpen(true);
    setActiveReplyBox(focusComment.commentId);
    setHighlightCommentId(focusComment.commentId);
  }, [focusComment, activeChapter?.id, comments]);
  useEffect(() => {
    if (!highlightCommentId || !isCommentsOpen) return;
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      const node = document.querySelector(`[data-comment-id="${CSS.escape(highlightCommentId)}"]`);
      if (node) { node.scrollIntoView({ block: 'center', behavior: 'smooth' }); clearInterval(timer); }
      else if (tries > 60) clearInterval(timer);
    }, 150);
    const fade = setTimeout(() => setHighlightCommentId(null), 4000);
    return () => { clearInterval(timer); clearTimeout(fade); };
  }, [highlightCommentId, isCommentsOpen]);

  // Le fond de page suit le thème de lecture (sinon une bande blanche
  // apparaissait sous le texte en thème sombre).
  useEffect(() => {
    // On repeint aussi les conteneurs de l'app (fond blanc par défaut) situés
    // sous la page de lecture, puis on restaure en quittant.
    const touched: { el: HTMLElement; prev: string }[] = [];
    // La page elle-meme (html) aussi : c'est elle que le WebView montre quand il
    // n'a pas encore dessine une zone pendant un defilement rapide.
    const pageBg = T.sky ? T.bg : themeBackground(T);
    let el: HTMLElement | null = readerRootRef.current?.parentElement || null;
    while (el) {
      touched.push({ el, prev: el.style.background });
      el.style.background = pageBg;
      if (el === document.documentElement) break;
      el = el.parentElement;
    }
    return () => { touched.forEach(({ el, prev }) => { el.style.background = prev; }); };
  }, [T.bg]);

  // Placé AVANT le return anticipé (état vide) : règles des hooks.
  // Échap ferme la feuille ouverte (la plus au-dessus d'abord).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (noteEditor) setNoteEditor(null);
      else if (isLyricardOpen) setIsLyricardOpen(false);
      else if (isCommentsOpen) { setIsCommentsOpen(false); setCommentParagraph(null); }
      else if (isChaptersOpen) setIsChaptersOpen(false);
      else if (toolsIdx !== null) setToolsIdx(null);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [noteEditor, isLyricardOpen, isCommentsOpen, isChaptersOpen, toolsIdx]);

  // Retour physique Android : ferme la feuille ouverte (commentaires, chapitres,
  // reglages...) au lieu de quitter la lecture.
  useAndroidBack(() => {
    if (noteEditor) { setNoteEditor(null); return true; }
    if (isLyricardOpen) { setIsLyricardOpen(false); return true; }
    if (isCommentsOpen) { setIsCommentsOpen(false); setCommentParagraph(null); return true; }
    if (isChaptersOpen) { setIsChaptersOpen(false); return true; }
    if (isSettingsOpen) { setIsSettingsOpen(false); return true; }
    if (toolsIdx !== null) { setToolsIdx(null); return true; }
    return false;
  });

  // Split chapter text into readable paragraphs
  const paragraphs = translatedParagraphs ?? originalParagraphs;

  if (!story.chapters || story.chapters.length === 0) {
    return (
      <div className="max-w-md mx-auto my-16 px-6 py-10 text-center rounded-[24px] bg-[#FBF7EF] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none text-[#241A14] dark:text-[#F1E8DA]">
        <p className="plume-hand -rotate-2 text-[22px] text-[#6A2FCF] dark:text-[#9B78EA]">{t('empty.patience')}</p>
        <h2 className="text-2xl font-bold mt-1 mb-6 font-serif">{t('empty.noChapterTitle')}</h2>
        <button 
          onClick={onBack}
          className="min-h-[44px] px-5 bg-[#9B78EA] text-[#241A14] border border-[#ECE7F3] rounded-full text-sm font-extrabold hover:brightness-105 transition inline-flex items-center space-x-2"
        >
          <ArrowLeft className="rtl:rotate-180 w-4 h-4" />
          <span>{t('common:back')}</span>
        </button>
      </div>
    );
  }

  // Handle comment submit
  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;
    onAddComment(activeChapter.id, newCommentText, commentParagraph);
    setNewCommentText('');
  };

  // Handle reply submit
  const handleReplySubmit = (commentId: string) => {
    const text = replyText[commentId];
    if (!text || !text.trim()) return;
    onAddReply(commentId, text);
    setReplyText({ ...replyText, [commentId]: '' });
    setActiveReplyBox(null);
  };

  // Emoji floating launcher
  const launchEmoji = (emoji: string) => {
    const id = ++emojiIdCounter.current;
    const newEmoji: FloatingEmoji = {
      id,
      emoji,
      x: 30 + Math.random() * 40, // percent container width
      y: 90
    };
    setFloatingEmojis(prev => [...prev, newEmoji]);
    
    // Animate up and clean
    setTimeout(() => {
      setFloatingEmojis(prev => prev.filter(e => e.id !== id));
    }, 2000);
  };

  // Saved Passage toggle — miroir serveur : la citation suit le compte (et non
  // l'appareil), et sa suppression se propage partout.
  const toggleSavePassage = (txt: string) => {
    const stripped = txt.replace(/^[#\-\*\s]+/, '').trim();
    if (savedQuotes.includes(stripped)) {
      setSavedQuotes(prev => prev.filter(q => q !== stripped));
      const serverId = quoteIdsRef.current[stripped];
      if (serverId) {
        delete quoteIdsRef.current[stripped];
        fetch(`/api/me/quotes/${encodeURIComponent(serverId)}`, { method: 'DELETE', headers: authHeaders() }).catch(() => {});
      } else {
        pendingQuoteDeletesRef.current.add(stripped);
      }
    } else {
      setSavedQuotes(prev => [...prev, stripped]);
      fetch('/api/me/quotes', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ content: stripped, storyId: story.id, chapterId: activeChapter?.id, storyTitle: story.title, author: story.authorName }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((q) => {
          if (!q) return;
          if (pendingQuoteDeletesRef.current.delete(stripped)) {
            fetch(`/api/me/quotes/${encodeURIComponent(q.id)}`, { method: 'DELETE', headers: authHeaders() }).catch(() => {});
            return;
          }
          quoteIdsRef.current[stripped] = q.id;
        })
        .catch(() => {});
      pendingQuoteDeletesRef.current.delete(stripped);
      showToast(t('toast.quoteSaved'));
    }
  };

  const handleLikePassage = (index: number) => {
    const key = `${activeChapter.id}_p_${index}`;
    const wasLiked = likedPassagesMe[key];
    // Optimiste, puis valeur serveur (persistée, visible par tous les lecteurs).
    setLikedPassagesMe(prev => ({ ...prev, [key]: !wasLiked }));
    setPassageLikes(prev => ({
      ...prev,
      [key]: Math.max(0, (prev[key] || 0) + (wasLiked ? -1 : 1))
    }));
    fetch('/api/passage-likes/toggle', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ storyId: story.id, chapterId: activeChapter.id, paragraphIndex: index }),
    })
      .then((r) => { if (!r.ok) throw new Error(`passage-like ${r.status}`); return r.json(); })
      .then((d) => {
        if (!d) return;
        setLikedPassagesMe(prev => ({ ...prev, [key]: !!d.liked }));
        setPassageLikes(prev => ({ ...prev, [key]: d.count }));
      })
      .catch(() => {
        // Retour arriere de la mise a jour optimiste.
        setLikedPassagesMe(prev => ({ ...prev, [key]: !!wasLiked }));
        setPassageLikes(prev => ({ ...prev, [key]: Math.max(0, (prev[key] || 0) + (wasLiked ? 1 : -1)) }));
        showToast(t('toast.syncFailed'), 'error');
      });
  };


  const openLyricardCreator = (txt: string) => {
    const activeSelection = window.getSelection()?.toString().trim();
    const recordedSelection = lastSelectedTextRef.current;
    
    let textToUse = '';
    
    if (activeSelection && activeSelection.length > 0) {
      textToUse = activeSelection;
    } else if (recordedSelection && recordedSelection.length > 0 && txt.includes(recordedSelection)) {
      textToUse = recordedSelection;
    } else {
      textToUse = txt;
    }
    
    const stripped = textToUse.replace(/^[#\-\*\s]+/, '').trim();
    // Œuvre protégée : courte citation uniquement (droit de citation).
    const quote = copyProtected ? clampQuote(stripped) : stripped;
    if (quote !== stripped) showToast(tLicense('quoteTrimmed', { max: SHORT_QUOTE_MAX_CHARS }));
    setLyricText(quote);
    setIsLyricardOpen(true);
  };

  const handleLyricCustomBackgroundUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast(t('toast.selectImage'));
      return;
    }

    if (file.size > 6 * 1024 * 1024) {
      showToast(t('toast.imageTooLarge'));
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const imageDataUrl = String(reader.result || '');
      const image = new Image();

      image.onload = () => {
        lyricCustomBgImageRef.current = image;
        setLyricCustomBg(imageDataUrl);
        setLyricBg('custom');
      };

      image.onerror = () => {
        showToast(t('toast.imageLoadFailed'));
      };

      image.src = imageDataUrl;
    };

    reader.readAsDataURL(file);
  };

  // Helper to draw the Plume app logo vector art on canvas
  const drawPlumeLogo = (ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    const plumePinkPurple = ctx.createLinearGradient(0, 100, 100, 0);
    plumePinkPurple.addColorStop(0, '#7C3AED');
    plumePinkPurple.addColorStop(0.35, '#A855F7');
    plumePinkPurple.addColorStop(0.7, '#D946EF');
    plumePinkPurple.addColorStop(1, '#EC4899');

    const plumeDarkQuill = ctx.createLinearGradient(0, 100, 105, 0);
    plumeDarkQuill.addColorStop(0, '#120626');
    plumeDarkQuill.addColorStop(0.5, '#1E103E');
    plumeDarkQuill.addColorStop(1, '#2D1160');

    const silverSpine = ctx.createLinearGradient(0, 0, 100, 100);
    silverSpine.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    silverSpine.addColorStop(1, 'rgba(236, 236, 241, 0.4)');

    ctx.translate(5, 5); 
    ctx.scale(0.9, 0.9);   

    const p1 = new Path2D("M 12 85 C 13 84, 15 80, 16 75 C 18 64, 25 55, 33 48 C 39 42, 45 40, 50 38 C 45 44, 38 52, 33 65 C 28 75, 23 85, 12 85 Z");
    ctx.fillStyle = plumeDarkQuill;
    ctx.fill(p1);

    const p2 = new Path2D("M 14 83 C 25 80, 35 68, 42 56 C 49 44, 55 30, 54 15 C 50 18, 46 22, 43 25 C 40 18, 35 24, 32 30 C 26 42, 20 62, 14 83 Z");
    ctx.fillStyle = plumePinkPurple;
    ctx.fill(p2);

    const p3 = new Path2D("M 54 15 C 51 24, 46 32, 42 38 T 32 50 C 29 55, 28 64, 25 72");
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 0.75;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.3;
    ctx.stroke(p3);
    ctx.globalAlpha = 1.0; 

    const p4 = new Path2D("M 10 90 Q 22 75, 36 52 Q 48 30, 54 12");
    ctx.strokeStyle = silverSpine;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.stroke(p4);

    const p5 = new Path2D("M 10 90 L 7 93 L 5 95 L 9 92 Z");
    ctx.fillStyle = '#1E1B4B';
    ctx.fill(p5);
    ctx.strokeStyle = '#7C3AED';
    ctx.lineWidth = 0.5;
    ctx.stroke(p5);

    ctx.restore();
  };

  const drawPlumeCard = (canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, 800, 800);

    const gradient = ctx.createLinearGradient(0, 800, 800, 0);
    let txtColor = '#ffffff';
    let strokeColor = 'rgba(255, 255, 255, 0.15)';
    let watermarkColor = 'rgba(255, 255, 255, 0.6)';
    let titleColor = '#ffffff';

    if (lyricBg === 'custom' && lyricCustomBgImageRef.current) {
      const image = lyricCustomBgImageRef.current;
      const canvasSize = 800;
      const imageRatio = image.width / image.height;
      const canvasRatio = 1;
      let drawWidth = canvasSize;
      let drawHeight = canvasSize;
      let drawX = 0;
      let drawY = 0;

      if (imageRatio > canvasRatio) {
        drawHeight = canvasSize;
        drawWidth = canvasSize * imageRatio;
        drawX = (canvasSize - drawWidth) / 2;
      } else {
        drawWidth = canvasSize;
        drawHeight = canvasSize / imageRatio;
        drawY = (canvasSize - drawHeight) / 2;
      }

      ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);

      const customOverlay = ctx.createLinearGradient(0, 0, 800, 800);
      customOverlay.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
      customOverlay.addColorStop(0.5, 'rgba(0, 0, 0, 0.22)');
      customOverlay.addColorStop(1, 'rgba(10, 5, 25, 0.72)');
      ctx.fillStyle = customOverlay;
      ctx.fillRect(0, 0, 800, 800);
    } else {
      const preset = PLUMECARD_BGS.find((b) => b.id === lyricBg) || PLUMECARD_BGS[0];
      preset.stops.forEach((c, i) => gradient.addColorStop(i / (preset.stops.length - 1), c));
      if (!preset.dark) {
        txtColor = '#241A14';
        titleColor = '#5626A8';
        strokeColor = 'rgba(36, 26, 20, 0.15)';
        watermarkColor = 'rgba(36, 26, 20, 0.6)';
      }

      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 800, 800);
    }

    ctx.fillStyle = strokeColor;
    ctx.font = '320px serif';
    ctx.textAlign = 'left';
    ctx.fillText('“', 40, 270);

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(50, 70);
    ctx.lineTo(750, 70);
    ctx.stroke();

    ctx.fillStyle = titleColor;
    ctx.font = '900 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t('card.watermark'), 400, 48);

    let selectedFontFamily = 'Georgia, serif';
    let selectedFontWeight = 'bold';
    let selectedFontItalic = false;

    if (lyricTextStyle === 'sans') selectedFontFamily = '"Inter", Arial, sans-serif';
    else if (lyricTextStyle === 'mono') selectedFontFamily = '"JetBrains Mono", Consolas, monospace';
    else if (lyricTextStyle === 'handwritten') {
      selectedFontFamily = '"Brush Script MT", "Segoe Script", cursive';
      selectedFontItalic = true;
    } else if (lyricTextStyle === 'playfair') {
      selectedFontFamily = '"Playfair Display", Georgia, serif';
      selectedFontWeight = '900';
    } else if (lyricTextStyle === 'garamond') {
      selectedFontFamily = 'Garamond, Baskerville, Georgia, serif';
      selectedFontWeight = '600';
    } else if (lyricTextStyle === 'cinzel') {
      selectedFontFamily = '"Cinzel", "Trajan Pro", "Times New Roman", serif';
      selectedFontWeight = '700';
    } else if (lyricTextStyle === 'cursive') {
      selectedFontFamily = '"Lucida Calligraphy", "Brush Script MT", cursive';
      selectedFontItalic = true;
      selectedFontWeight = '600';
    } else if (lyricTextStyle === 'poetic') {
      selectedFontFamily = '"Cormorant Garamond", Garamond, Georgia, serif';
      selectedFontItalic = true;
      selectedFontWeight = '700';
    } else if (lyricTextStyle === 'bold') {
      selectedFontFamily = 'Impact, "Arial Black", sans-serif';
      selectedFontWeight = '900';
    }

    const quoteWrapped = ` ${lyricText.trim()} `;

    const maxW = 620;
    const maxHeight = 430;

    const wrapText = (context: CanvasRenderingContext2D, text: string, maxWidth: number) => {
      const words = text.split(/\s+/);
      let line = '';
      const lines = [];
      for (let n = 0; n < words.length; n++) {
        let testLine = line + words[n] + ' ';
        let metrics = context.measureText(testLine);
        let testWidth = metrics.width;
        if (testWidth > maxWidth && n > 0) {
          lines.push(line.trim());
          line = words[n] + ' ';
        } else {
          line = testLine;
        }
      }
      lines.push(line.trim());
      return lines;
    };

    let optimalSize = 40;
    let finalLines: string[] = [];
    let lineH = Math.round(optimalSize * 1.5);
    
    while (optimalSize >= 14) {
      ctx.font = `${selectedFontItalic ? 'italic ' : ''}${selectedFontWeight} ${optimalSize}px ${selectedFontFamily}`;
      lineH = Math.round(optimalSize * 1.55);
      finalLines = wrapText(ctx, quoteWrapped, maxW);
      const totalBlockHeight = finalLines.length * lineH;
      if (totalBlockHeight <= maxHeight) {
        break;
      }
      optimalSize -= 1;
    }

    ctx.font = `${selectedFontItalic ? 'italic ' : ''}${selectedFontWeight} ${optimalSize}px ${selectedFontFamily}`;
    ctx.fillStyle = txtColor;
    ctx.textAlign = lyricAlign;

    const totalBlockHeight = finalLines.length * lineH;
    let startY = 385 - (totalBlockHeight / 2) + (lineH / 2);

    finalLines.forEach((l) => {
      let drawX = 400;
      if (lyricAlign === 'left') drawX = 90;
      if (lyricAlign === 'right') drawX = 710;
      ctx.fillText(l, drawX, startY);
      startY += lineH;
    });

    ctx.strokeStyle = strokeColor;
    ctx.beginPath();
    ctx.moveTo(50, 700);
    ctx.lineTo(750, 700);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = titleColor;
    ctx.font = 'bold 15px sans-serif';
    let maxTitle = story.title.toUpperCase();
    if (ctx.measureText(maxTitle).width > 420) {
      while (maxTitle.length > 5 && ctx.measureText(maxTitle + '...').width > 420) {
        maxTitle = maxTitle.slice(0, -1);
      }
      maxTitle += '...';
    }
    ctx.fillText(maxTitle, 90, 738);

    ctx.fillStyle = watermarkColor;
    let authorFontSize = 13;
    ctx.font = `italic ${authorFontSize}px sans-serif`;
    let authorText = isReservedWork ? copyrightNotice(story.authorName, story.publishDate) : t('card.storyBy', { author: story.authorName });
    
    while (authorFontSize > 9 && ctx.measureText(authorText).width > 420) {
      authorFontSize -= 0.5;
      ctx.font = `italic ${authorFontSize}px sans-serif`;
    }
    
    if (ctx.measureText(authorText).width > 420) {
      while (authorText.length > 10 && ctx.measureText(authorText + '...').width > 420) {
        authorText = authorText.slice(0, -1);
      }
      authorText += '...';
    }
    ctx.fillText(authorText, 90, 758);

    drawPlumeLogo(ctx, 665, 715, 0.45);
  };

  // IMPORTANT : appele DIRECTEMENT depuis le clic (pas de setTimeout), car le
  // partage natif `navigator.share` EXIGE un geste utilisateur : l'envelopper
  // dans un timer le casserait (NotAllowedError) dans l'APK et sur mobile.
  const exportLyricardImage = async () => {
    const previewCanvas = previewCanvasRef.current;
    if (!previewCanvas) return;
    setExportingLyricard(true);
    try {
      drawPlumeCard(previewCanvas);

      const fileName = `plume_citation_${story.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_')}.png`;

      // ── APPLICATION NATIVE (Android/iOS via Capacitor) ────────────────────
      // On ECRIT le PNG sur l'appareil (Filesystem) puis on l'ENREGISTRE
      // DIRECTEMENT dans la galerie Photos (plugin Media). Repli sur la feuille
      // de partage native si l'enregistrement direct echoue (ancien appareil,
      // permission refusee).
      if (Capacitor.isNativePlatform()) {
        const base64 = previewCanvas.toDataURL('image/png').split(',')[1];
        await Filesystem.writeFile({ path: fileName, data: base64, directory: Directory.Cache });
        const { uri } = await Filesystem.getUri({ path: fileName, directory: Directory.Cache });
        try {
          await Media.savePhoto({ path: uri, fileName, albumIdentifier: undefined });
          showToast(t('toast.cardSavedGallery'));
        } catch (mediaErr) {
          console.error('Enregistrement galerie echoue, repli sur le partage:', mediaErr);
          try {
            await Share.share({
              title: t('card.shareTitle'),
              text: t('card.shareText'),
              url: uri,
              dialogTitle: t('card.shareDialog'),
            });
          } catch (shareErr: any) {
            const msg = String(shareErr?.message || shareErr || '').toLowerCase();
            if (!msg.includes('cancel') && !msg.includes('abort')) throw shareErr;
          }
        }
        return;
      }

      // Le canvas -> Blob (plus fiable que toDataURL sur mobile).
      const blob: Blob | null = await new Promise((resolve) =>
        previewCanvas.toBlob((b) => resolve(b), 'image/png'),
      );
      if (!blob) throw new Error('canvas vide');

      const file = new File([blob], fileName, { type: 'image/png' });
      const nav: any = typeof navigator !== 'undefined' ? navigator : {};

      // 1) MOBILE (web ET application) : la feuille de PARTAGE native permet
      //    « Enregistrer l'image » / Photos / Fichiers. C'est le seul chemin
      //    fiable dans la WebView de l'APK (le <a download> y est ignore) et
      //    sur navigateur mobile (ou le download data-URL est capricieux).
      if (typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
        try {
          await nav.share({ files: [file], title: t('card.shareTitle'), text: t('card.shareText') });
          return;
        } catch (shareErr: any) {
          // Annulation volontaire : on n'enchaine pas sur un telechargement.
          if (shareErr?.name === 'AbortError') return;
          // Autre erreur de partage : on tente le telechargement classique.
        }
      }

      // 2) DESKTOP (ou pas de partage de fichiers) : telechargement via
      //    Object URL (plus robuste que la data-URL).
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = fileName;
      link.href = url;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    } catch (err) {
      console.error("Erreur d'exportation de la PlumeCard:", err);
      showToast(t('toast.cardSaveFailed'), "error");
    } finally {
      setExportingLyricard(false);
    }
  };

  // Theme styling definitions (V1 & V2 Adapted)
  // Get metadata block
  const chapterComments = comments.filter(c => c.chapterId === activeChapter.id);
  const paraCommentCounts: Record<number, number> = {};
  chapterComments.forEach((c) => { if (typeof c.paragraphIndex === 'number') paraCommentCounts[c.paragraphIndex] = (paraCommentCounts[c.paragraphIndex] || 0) + 1; });
  // Liste affichée dans le tiroir : un paragraphe précis, ou tout le chapitre.
  const drawerComments = commentParagraph === null ? chapterComments : chapterComments.filter((c) => c.paragraphIndex === commentParagraph);


  const chosenNarrator = narratorById(premiumVoice);
  const narratorLabel = !serverVoicesOn
    ? t('narrator.standardShort')
    : chosenNarrator?.name ?? t(premiumVoice === 'standard' ? 'narrator.standardName' : 'narrator.autoName');
  const statusNarrator = narratorById(narratorStatus.voice);
  const narratorStatusText = (() => {
    switch (narratorStatus.kind) {
      case 'premium': return t('narrator.readBy', { name: statusNarrator?.name ?? narratorLabel });
      case 'pending': return t(statusNarrator?.gender === 'female' ? 'narrator.pendingFemale' : 'narrator.pendingMale', { name: statusNarrator?.name ?? narratorLabel });
      case 'checking': return t('narrator.checking');
      case 'uncovered': return t('narrator.uncovered');
      default: return t('narrator.standardActive');
    }
  })();

  return (
    <div ref={readerRootRef} className={`min-h-screen pb-24 transition-colors duration-500 ${T.dark ? 'dark' : ''} ${isDawn ? 'isolate' : ''}`} style={{ background: isDawn ? T.bg : themeBackground(T), color: T.fg }}>
      {isDawn && <DawnSky progress={chapterProgress} base={T.gradient} />}
      <PiperDownloadBanner download={piperDownload} />
      {/* Revenir en haut en un clic (au-dessus du lecteur audio s'il est ouvert). */}
      {showScrollTop && !isSettingsOpen && !isChaptersOpen && !isCommentsOpen && !isLyricardOpen && !noteEditor && (
        <button
          id="reader-scroll-top"
          onClick={scrollReaderToTop}
          aria-label={t('nav.backToTop')}
          className="fixed end-4 z-40 w-12 h-12 rounded-full flex items-center justify-center bg-[#7C3AED] text-white shadow-[0_4px_16px_rgba(36,26,20,0.25)] transition hover:brightness-110 active:scale-95"
          style={{ bottom: `calc(env(safe-area-inset-bottom, 0px) + ${audiobookEnabled ? 156 : 24}px)` }}
        >
          <ChevronUp className="w-6 h-6" />
        </button>
      )}
      {!isImmersive && <div className="max-w-3xl mx-auto px-3"><LiveReadingProgress storyId={story.id} excludeUserId={currentUser.id} /></div>}
      {/* Lettrine du premier paragraphe (style liseuse douce). */}
      <style>{`.plume-dropcap::first-letter{float:left;font-family:Fraunces,Georgia,serif;font-size:3.4em;line-height:0.85;font-weight:600;padding:0.06em 0.1em 0 0;color:${T.accent};}${isDawn ? '.plume-dropcap::first-letter{background:linear-gradient(160deg,#FFE7A3 0%,#E9B65A 50%,#E8789A 100%);-webkit-background-clip:text;background-clip:text;color:transparent;}' : ''}`}</style>
      {/* Bouton flottant rond discret : réglages d’affichage (« Aa »). */}
      {!isImmersive && !isSettingsOpen && !isChaptersOpen && !isCommentsOpen && !isLyricardOpen && !noteEditor && (
        <button
          type="button"
          onClick={() => setIsSettingsOpen(true)}
          aria-label={t('header.displaySettings')}
          className="fixed z-40 w-12 h-12 rounded-full flex items-center justify-center font-serif text-[15px] font-semibold transition active:scale-95"
          style={{ right: audiobookEnabled ? '4.5rem' : '0.75rem', bottom: 'max(6rem, calc(env(safe-area-inset-bottom) + 5rem))', background: T.surface, color: T.accent, boxShadow: '0 4px 16px rgba(36,26,20,0.10)' }}
        >Aa</button>
      )}
      {/* Filtre lumière bleue (teinte chaude par-dessus tout le lecteur). */}
      {prefs.warmth > 0 && <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-[60]" style={{ background: '#ff9a3c', opacity: prefs.warmth * 0.6, mixBlendMode: 'multiply' }} />}
      
      {/* 1. BARRE DU HAUT (style liseuse) : retour, titre + chapitre, sommaire,
          défilement auto, livre audio, réglages — et la progression du chapitre. */}
      {!isImmersive && (
        <div className="sticky top-0 z-30 px-3 pb-2" style={{ paddingTop: 'max(0.6rem, env(safe-area-inset-top))', background: `linear-gradient(${T.bg} 70%, ${T.bg}00)` }}>
          <div className="max-w-3xl mx-auto flex items-center gap-0.5 px-0.5 py-1">
            <button id="reader-back-btn" onClick={onBack} aria-label={t('header.backToStory')} className="p-2 rounded-xl" style={{ color: T.fg }}>
              <ArrowLeft className="rtl:rotate-180 w-5 h-5" />
            </button>
            <div className="flex-1 min-w-0 leading-tight text-center px-1">
              <p className="font-serif text-[15px] line-clamp-2 text-balance" style={{ color: T.fg }}>
                <span style={{ color: T.muted }}>{tomeLabel ? t('header.tomeShort', { n: tomeLabel.tomeNumber }) : ''}{t('header.chapterN', { n: activeChapterIndex + 1 })}{activeChapter?.title ? ' : ' : ''}</span>
                <span className="font-semibold">{activeChapter?.title || story.title}</span>
              </p>
              {chapterLeftMin > 0 && <p className="text-[11px] mt-0.5" style={{ color: T.muted }}>{t('header.minLeft', { n: chapterLeftMin })}</p>}
            </div>
            {currentUser.role === 'Administrateur' && onToggleFeatured && (
              <button onClick={() => onToggleFeatured(story.id)} title={story.featured ? t('header.unfeature') : t('header.feature')} className="p-2 rounded-xl" style={{ color: story.featured ? '#f59e0b' : T.muted }}>
                <Sparkles className="w-[18px] h-[18px]" />
              </button>
            )}
            <button onClick={() => setIsChaptersOpen(true)} aria-label={t('header.chapters')} title={t('header.chapters')} className="p-2 rounded-xl" style={{ color: T.fg }}>
              <List className="w-[19px] h-[19px]" />
            </button>
            <button onClick={toggleAutoScroll} aria-label={autoScrolling ? t('header.autoScrollStop') : t('header.autoScrollStart')} title={t('header.autoScroll')} className="p-2 rounded-xl" style={{ color: autoScrolling ? '#fff' : T.fg, background: autoScrolling ? T.accent : 'transparent' }}>
              <ScrollText className="w-[19px] h-[19px]" />
            </button>
            <button id="reader-download-btn" onClick={toggleDownload} title={downloaded ? t('header.downloaded') : t('header.download')} className="p-2 rounded-xl" style={{ color: downloaded ? T.accent : T.fg }}>
              {downloaded ? <Check className="w-[18px] h-[18px]" /> : <Download className="w-[18px] h-[18px]" />}
            </button>
            <button onClick={() => setIsSettingsOpen(true)} aria-label={t('header.displaySettings')} title={t('header.displaySettings')} className="p-2 rounded-xl" style={{ color: T.fg }}>
              <Settings className="w-[19px] h-[19px]" />
            </button>
          </div>
          {/* Progression dans le chapitre */}
          <div className="max-w-3xl mx-auto mt-2 h-[3px] rounded-full overflow-hidden" style={{ background: T.line }}>
            <div className="h-full rounded-full transition-[width] duration-150" style={{ width: `${Math.round(chapterProgress * 100)}%`, background: isDawn ? 'linear-gradient(90deg, #4A2C6B, #E8789A 45%, #F6A86B 75%, #FFD27A)' : T.accent, opacity: isDawn ? 0.9 : 0.55 }} />
          </div>
        </div>
      )}

      <ReaderSettingsSheet
        open={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        prefs={prefs}
        setPrefs={setPrefs}
        onReset={() => setPrefsState({ ...DEFAULT_READER_PREFS })}
        theme={T}
        autoScrolling={autoScrolling}
        onToggleAutoScroll={toggleAutoScroll}
        soundscape={activeSoundscape}
        setSoundscape={setActiveSoundscape}
        soundVolume={soundVolume}
        setSoundVolume={setSoundVolume}
        spatialAudioOn={spatialAudioOn}
        setSpatialAudioOn={setSpatialAudioOn}
        cinema={isCinemaMode}
        setCinema={setIsCinemaMode}
        audiobookEnabled={audiobookEnabled}
        setAudiobookEnabled={setAudiobookEnabled}
        speechRate={speechRate}
        setSpeechRate={setSpeechRate}
        voiceGender={voiceGender}
        setVoiceGender={setVoiceGender}
        premiumVoice={premiumVoice}
        setPremiumVoice={setPremiumVoice}
        voicesLocked={!serverVoicesOn}
        sampleLang={narratorSampleLang}
        onImmersive={() => { setIsSettingsOpen(false); setIsImmersive(true); }}
      />

      {/* 2. FLOATING FLOATING IMMERSIVE CLOSE TOOL - SHOWN EXCLUSIVELY DURING FOCUS/IMMERSIVE MODE */}
      {isImmersive && (
        <div className="fixed top-4 end-4 z-50 animate-fade-in select-none">
          <button
            id="exit-immersive-floating-btn"
            onClick={() => setIsImmersive(false)}
            className="flex items-center space-x-1.5 px-4 min-h-[44px] rounded-full bg-[#FBF7EF] text-[#241A14] text-[13px] font-extrabold border border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>{t('immersive.close')}</span>
          </button>
        </div>
      )}

      {/* LECTEUR AUDIO FLOTTANT (« livre audio ») — rendu via un PORTAL sur
          document.body avec un z-index tres eleve pour passer AU-DESSUS de la
          barre de navigation du bas (qui a un z-index extreme). Visible des que
          la fonctionnalite est activee (l'indisponibilite eventuelle de la
          synthese est signalee au moment du clic). */}
      {audiobookEnabled && !isImmersive && !isLyricardOpen && !isSettingsOpen && !isChaptersOpen && !isCommentsOpen && !noteEditor && createPortal(
        <div className="fixed end-3 z-[2147483000] animate-fade-in select-none" style={{ bottom: 'max(6rem, calc(env(safe-area-inset-bottom) + 5rem))' }}>
          {audioMini ? (
            // REPLIÉ : petite pastille discrète (icône casque) — tap pour rouvrir.
            <button
              onClick={() => setAudioMini(false)}
              aria-label={t('audio.open')}
              title={t('audio.audiobook')}
              className={`relative flex items-center justify-center w-12 h-12 rounded-full bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] transition ${isSpeaking ? 'ring-2 ring-offset-2 ring-[#7C3AED]' : ''}`}
            >
              <Headphones className="w-5 h-5" />
              {isSpeaking && <span className="absolute -top-0.5 -end-0.5 w-3 h-3 rounded-full bg-[#9B78EA] border border-[#ECE7F3] animate-pulse" />}
            </button>
          ) : (
            // DÉPLOYÉ : lecteur complet, avec un « × » pour le replier.
            <div className="flex items-center gap-2 ps-2 pe-2 py-1.5 rounded-full bg-[#FBF7EF] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)]">
              <button
                onClick={toggleAudiobook}
                aria-label={isSpeaking ? t('audio.pause') : t('audio.listenBook')}
                className="flex items-center justify-center w-11 h-11 rounded-full bg-[#9B78EA] text-[#241A14] border border-[#ECE7F3] active:translate-y-px transition shrink-0"
              >
                {isSpeaking ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ms-0.5" />}
              </button>
              <div className="flex items-center gap-1.5">
                <span className="font-serif text-[14px] font-bold tracking-[-0.02em]">
                  {isSpeaking ? t('audio.playing') : t('audio.audiobook')}
                </span>
                {neuralReady && (
                  <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3] rotate-[-4deg]" title={t('audio.neural')}>HD</span>
                )}
                {/* Vitesse de lecture */}
                <select
                  value={speechRate}
                  onChange={(e) => setSpeechRate(Number(e.target.value))}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-[#EFE6D6] dark:bg-[#14100D] rounded-full border border-[#ECE7F3]/40 dark:border-[#3A2F27] text-[12px] font-bold px-2 py-1.5 outline-none cursor-pointer focus:ring-2 focus:ring-[#7C3AED]"
                  title={t('audio.speed')}
                >
                  <option className="text-black" value={0.75}>{formatNumber(0.75)}×</option>
                  <option className="text-black" value={1}>1×</option>
                  <option className="text-black" value={1.25}>{formatNumber(1.25)}×</option>
                  <option className="text-black" value={1.5}>{formatNumber(1.5)}×</option>
                  <option className="text-black" value={2}>2×</option>
                </select>
                {isSpeaking && (
                  <button
                    onClick={stopAudiobook}
                    aria-label={t('audio.stop')}
                    className="flex items-center justify-center w-9 h-9 rounded-full border border-[#ECE7F3]/40 dark:border-[#3A2F27] hover:bg-[#EFE6D6] dark:hover:bg-[#3A2F27] transition shrink-0"
                    title={t('audio.stopTitle')}
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                  </button>
                )}
                {/* Replier le lecteur (le rend minuscule sans couper la lecture). */}
                <button
                  onClick={() => setAudioMini(true)}
                  aria-label={t('audio.minimize')}
                  className="flex items-center justify-center w-9 h-9 rounded-full border border-[#ECE7F3]/40 dark:border-[#3A2F27] hover:bg-[#EFE6D6] dark:hover:bg-[#3A2F27] transition shrink-0"
                  title={t('audio.minimizeTitle')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>,
        document.body,
      )}

      {/* ÉDITEUR DE NOTE PERSONNELLE (annotation privée d'un paragraphe). */}
      {noteEditor && createPortal(
        <div className="fixed inset-0 z-[2147483000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setNoteEditor(null)}>
          <div className="w-full max-w-sm bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] rounded-[22px] border border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-3">
              <StickyNote className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />
              <h3 className="font-serif text-[20px] font-bold tracking-[-0.02em]">{t('note.title')}</h3>
              <span className="plume-hand text-[18px] text-[#9B78EA] -rotate-2">{t('note.private')}</span>
              <button onClick={() => setNoteEditor(null)} aria-label={t('common:close')} className="ms-auto p-1 text-[#9A8F86] hover:text-[#241A14] dark:hover:text-[#F1E8DA]"><X className="w-4 h-4" /></button>
            </div>
            <textarea
              value={noteEditor.value}
              onChange={(e) => setNoteEditor({ ...noteEditor, value: e.target.value })}
              rows={4}
              maxLength={2000}
              autoFocus
              placeholder={t('note.placeholder')}
              className="w-full bg-[#FBF7EF] dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-[14px] p-3 text-sm outline-none resize-none focus:ring-2 focus:ring-[#7C3AED]"
            />
            <div className="flex items-center gap-2 mt-3">
              {annotations[annKey(activeChapter.id, noteEditor.idx)]?.note && (
                <button onClick={async () => { const idx = noteEditor.idx; if (!(await confirmDelete(t('common:confirmDelete.note')))) return; saveAnnotation(idx, { note: null }); setNoteEditor(null); }} className="text-[11px] font-bold text-red-500 hover:text-red-600">{t('common:delete')}</button>
              )}
              <button onClick={() => { saveAnnotation(noteEditor.idx, { note: noteEditor.value.trim() || null }); setNoteEditor(null); }} className="ms-auto px-5 min-h-[44px] rounded-full bg-[#9B78EA] text-[#241A14] border border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] text-[13px] font-extrabold transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none">{t('common:save')}</button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* 3. PAGE DE LECTURE : texte pleine largeur, sans cadre (style liseuse). */}
      <div className="max-w-3xl mx-auto py-4 relative" style={{ paddingLeft: MARGIN_PX[prefs.margins], paddingRight: MARGIN_PX[prefs.margins] }}>
        <main className={`transition-all duration-500 ${isImmersive ? 'py-16' : ''}`}>

          {!hasChapters && (
            <div className="text-center py-16 px-4">
              <div className="text-4xl mb-3">📖</div>
              <h2 className="text-[22px] font-serif font-bold tracking-[-0.02em] mb-2">{t('empty.noChapterShort')}</h2>
              <p className="text-sm text-[#6B5A48] dark:text-[#B8A992] max-w-xs mx-auto">
                {isOwnStory
                  ? t('empty.ownStory')
                  : t('empty.comeBack')}
              </p>
            </div>
          )}


          {/* Chapter headers — direction design : UN seul label (au lieu de trois
              lignes de majuscules mono) + le titre serif mis en avant, et on
              sort lectures/likes du seuil de lecture (ils vivent sur la fiche).
              Il ne reste que ce qui prepare la lecture : reperage + duree. */}
          <div className="relative text-center mb-10 pb-8" style={{ borderBottom: isDawn ? 'none' : `1px solid ${T.line}` }}>
            {isDawn && (
              <svg aria-hidden="true" viewBox="0 0 64 24" className="mx-auto mb-2 w-12 h-[18px]">
                <path d="M6 20 C20 18 40 10 58 3 C46 12 30 18 12 21 Z" fill="#E9B65A" opacity=".9" />
                <path d="M6 20 L3 22" stroke="#E9B65A" strokeWidth="1.2" strokeLinecap="round" />
              </svg>
            )}
            {isDawn && (
              <span aria-hidden="true" className="absolute inset-x-0 bottom-0 flex items-end justify-center">
                <span className="h-px flex-1" style={{ background: 'linear-gradient(90deg, rgba(233,182,90,0), rgba(233,182,90,.55))' }} />
                <span className="w-7 h-3.5 rounded-t-full -mb-px" style={{ background: 'radial-gradient(circle at 50% 100%, #FFE7A3, #E9B65A 60%, rgba(233,182,90,.2))' }} />
                <span className="h-px flex-1" style={{ background: 'linear-gradient(90deg, rgba(233,182,90,.55), rgba(233,182,90,0))' }} />
              </span>
            )}
            <span className="plume-hand text-[20px] block mb-2 leading-none -rotate-1" style={{ color: T.accent }}>
              {tomeLabel
                ? t('chapter.tomeChapter', { tome: tomeLabel.tomeNumber, n: tomeLabel.chapterInTome })
                : t('chapter.chapterOf', { n: activeChapterIndex + 1, total: story.chapters.length })}
              {' · '}{t('chapter.readTime', { time: formatMinutes(chapterMinutes(activeChapter)) })}
            </span>
            <h2 className="text-[1.75rem] md:text-[2.2rem] font-serif font-bold tracking-[-0.03em] mb-3 leading-tight text-balance">
              {translatedText?.title || activeChapter.title}
            </h2>

            {!isImmersive && (
              <div className="flex items-center justify-center gap-2 text-[11px] select-none" style={{ color: T.muted }}>
                <span>{t('chapter.paragraphs', { count: formatNumber(paragraphs.length) })}</span>
                <span className="opacity-40">·</span>
                <span>{t('chapter.words', { count: formatNumber(Math.round(plainFromHtml(activeChapter.content).length / 5)) })}</span>
              </div>
            )}
          </div>

          {(translation.available || translation.locked) && hasChapters && !isImmersive && (
            <TranslationBar
              locked={translation.locked}
              targets={translation.targets}
              defaultTarget={translation.defaultTarget}
              target={translation.target}
              translated={!!translatedText}
              loading={translation.loading}
              error={translation.error}
              paragraphFeaturesOff={paragraphFeaturesOff}
              onTranslate={(l) => { stopAudiobook(); translation.enable(l); }}
              onShowOriginal={() => { stopAudiobook(); translation.disable(); }}
            />
          )}

          <NarratorSheet open={isNarratorOpen} onClose={() => setIsNarratorOpen(false)} T={T} value={premiumVoice} locked={!serverVoicesOn} onChange={(v) => { setPremiumVoice(v); setIsNarratorOpen(false); }} sampleLang={narratorSampleLang} />
          {/* Carte « Lecture audio » en tête de chapitre (comme sur les liseuses). */}
          {audiobookEnabled && !isImmersive && hasChapters && (
            <div className="mb-8 rounded-[20px] p-4 flex flex-wrap items-center gap-3" style={{ background: T.surface }}>
              <button
                type="button"
                onClick={toggleAudiobook}
                aria-label={isSpeaking ? t('audio.pause') : t('audio.listenChapter')}
                className="w-12 h-12 rounded-full flex items-center justify-center text-[#241A14] shrink-0 transition active:translate-y-px"
                style={{ background: '#9B78EA' }}
              >
                {isSpeaking ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ms-0.5" />}
              </button>
              <div className="flex-1 min-w-0">
                <p className="plume-hand text-[18px] leading-none -rotate-1" style={{ color: T.accent }}>{t('audio.cardTitle')}</p>
                <p className="font-serif text-[17px] font-bold tracking-[-0.02em] leading-tight">{isSpeaking ? t('audio.playingLong') : t('audio.listenChapter')}</p>
                <p className="text-[11px]" style={{ color: narratorStatus.kind === 'pending' ? T.fg : T.muted }} role="status" data-testid="narrator-status">{narratorStatusText}</p>
              </div>
              <select
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                aria-label={t('audio.speed')}
                className="rounded-full text-[13px] font-bold px-3 min-h-[44px] outline-none"
                style={{ background: T.bg, color: T.fg, border: `1px solid ${T.line}` }}
              >
                {[0.75, 1, 1.25, 1.5, 2].map((r) => <option key={r} value={r}>{formatNumber(r)}×</option>)}
              </select>
              <button
                type="button"
                onClick={() => setIsNarratorOpen(true)}
                aria-haspopup="dialog"
                aria-label={t('narrator.change')}
                data-testid="narrator-button"
                className="basis-full justify-center inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-full text-[12px] font-bold transition active:translate-y-px"
                style={{ background: T.bg, color: T.fg, border: `1px solid ${T.line}` }}
              >
                <Mic className="w-3.5 h-3.5" style={{ color: T.accent }} /> {t('narrator.button', { name: narratorLabel })}
              </button>
            </div>
          )}

          {/* APERCU AUTEUR : chapitre pas encore publie, lu comme un lecteur le verra. */}
          {isOwnStory && activeChapter.isPublished === false && activeChapter.id !== '__empty__' && (
            <div role="status" data-testid="author-preview-banner" className="mb-5 rounded-2xl px-4 py-3 text-[13px] font-sans flex items-start gap-2" style={{ background: '#FFF3CC', color: '#6B4A06' }}>
              <span aria-hidden className="text-[16px] leading-none mt-0.5">👁</span>
              <span>
                <span className="block font-bold">{t('preview.title')}</span>
                {activeChapter.scheduledAt && Date.parse(activeChapter.scheduledAt) > Date.now()
                  ? t('preview.scheduled', { date: new Date(activeChapter.scheduledAt).toLocaleString(i18nInstance.language, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) })
                  : t('preview.draft')}
              </span>
            </div>
          )}

          {/* CINEMA AND TEXT DISPLAY LAYOUT */}
          <article 
            id={`chapter-content-${activeChapter.id}`}
            className={copyProtected ? 'select-none' : 'select-text'}
            data-copy-protected={copyProtected ? 'true' : undefined}
            onCopy={handleProtectedCopy}
            onCut={handleProtectedCopy}
            onContextMenu={copyProtected ? (e) => e.preventDefault() : undefined}
            style={{ ...(copyProtected ? { WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none' } : {}), fontSize: `${prefs.fontSize}px`, fontFamily: fontCss(prefs.font), lineHeight: prefs.lineHeight, textAlign: prefs.align, hyphens: prefs.align === 'justify' ? 'auto' : 'manual', WebkitHyphens: prefs.align === 'justify' ? 'auto' : 'manual' } as React.CSSProperties}
            lang={displayLang}
            dir={isRtlLanguage(displayLang) ? 'rtl' : undefined}
          >
            {paragraphs.map((para, pIdx) => {
              const pText = para.text;
              const capKey = `${activeChapter.id}_p_${pIdx}`;
              const isPFocus = activeParagraphIndex === pIdx;
              const plikes = passageLikes[capKey] || 0;
              const hasLikedPass = likedPassagesMe[capKey];
              const ann = paragraphFeaturesOff ? undefined : annotations[annKey(activeChapter.id, pIdx)];

              return (
                <div
                  key={pIdx}
                  id={`p-idx-${pIdx}`}
                  data-paragraph-index={pIdx}
                  onClick={() => handleParagraphSelect(pIdx)}
                  style={{
                    // Lignes vides du document d'origine : espace en plus, sans paragraphe fantome.
                    marginBottom: `${PARA_GAP_EM[prefs.paraSpacing] + (para.gapAfter || 0) * 1.4}em`,
                    paddingRight: 30,
                    ...(ann?.color ? { backgroundColor: `${ann.color}2e`, boxShadow: `inset 3px 0 0 ${ann.color}`, paddingLeft: 8, borderRadius: 6 } : {}),
                    ...(isSpeaking && isPFocus ? { backgroundColor: `${T.accent}1f`, borderRadius: 6 } : {}),
                    // Réserve la place de la pastille de note : elle ne masque plus la 1re lettre.
                    ...(ann?.note && !isImmersive ? { paddingLeft: 26 } : {}),
                  }}
                  className={`relative transition-all duration-500 cursor-pointer ${
                    isCinemaMode ? (isPFocus ? 'opacity-100' : 'opacity-20 blur-[0.4px] select-none') : ''
                  }`}
                >
                  {/* Bulle de commentaires dans la marge (comme sur les liseuses web). */}
                  {!isImmersive && !paragraphFeaturesOff && (() => {
                    const n = paraCommentCounts[pIdx] || 0;
                    return (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setCommentParagraph(pIdx); setIsCommentsOpen(true); }}
                        aria-label={n ? t('para.viewComments', { count: formatNumber(n) }) : t('para.comment')}
                        className="absolute end-0 top-1 flex flex-col items-center gap-0.5"
                        style={{ opacity: n ? 1 : (isPFocus ? 0.7 : 0.22) }}
                      >
                        <span className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: n ? T.accent : T.surface, color: n ? '#fff' : T.muted }}>
                          <MessageCircle className="w-3.5 h-3.5" />
                        </span>
                        {n > 0 && <span className="text-[10px] font-bold leading-none" style={{ color: T.muted }}>{formatNumber(n)}</span>}
                      </button>
                    );
                  })()}
                  {/* Indicateur de note perso : petite pastille cliquable. */}
                  {ann?.note && !isImmersive && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setNoteEditor({ idx: pIdx, value: ann.note || '' }); }}
                      aria-label={t('para.viewNote')}
                      className="absolute start-0.5 top-1 z-10 w-5 h-5 rounded-full bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3] flex items-center justify-center -rotate-6"
                      title={t('para.viewNote')}
                    >
                      <StickyNote className="w-3 h-3" />
                    </button>
                  )}
                  {/* Floating discrete react toolbar next to hovered/focused paragraph */}
                  {!isImmersive && !paragraphFeaturesOff && (
                    <div className={`relative mt-2 ms-auto w-fit z-10 items-center space-x-2.5 bg-[#FBF7EF] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-full py-1.5 px-3.5 text-[11px] shadow-[0_2px_12px_rgba(124,58,237,0.08)] animate-fade-in ${toolsIdx === pIdx ? 'flex' : 'hidden'}`}>
                      {/* Like paragraph line (hidden in Cinema mode) */}
                      {!isCinemaMode && (
                        <>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleLikePassage(pIdx);
                            }}
                            className={`flex items-center space-x-0.5 font-bold transition hover:text-[#9B78EA] ${hasLikedPass ? 'text-[#9B78EA]' : 'text-[#6B5A48] dark:text-[#B8A992]'}`}
                            title={t('para.like')}
                          >
                            <Heart className={`w-4 h-4 ${hasLikedPass ? 'fill-[#9B78EA] text-[#9B78EA]' : ''}`} />
                            <span>{plikes}</span>
                          </button>

                          <div className="w-px h-3 bg-[#ECE7F3] dark:bg-[#3A2F27]" />
                        </>
                      )}
                      
                      {/* Copy / Save Quote */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSavePassage(pText);
                        }}
                        className={`font-black hover:text-[#7C3AED] ${savedQuotes.includes(pText.replace(/^[#\-\*\s]+/, '').trim()) ? 'text-[#7C3AED] dark:text-[#B9A2F1]' : 'text-[#6B5A48] dark:text-[#B8A992]'}`}
                        title={t('para.saveQuote')}
                      >
                        <Bookmark className="w-4 h-4" />
                      </button>

                      <div className="w-px h-3 bg-[#ECE7F3] dark:bg-[#3A2F27]" />

                      {/* Surligner ce paragraphe (annotation privée) */}
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleHighlight(pIdx); }}
                        className={`font-black hover:text-[#7C3AED] ${annotations[annKey(activeChapter.id, pIdx)]?.color ? 'text-[#7C3AED] dark:text-[#EBE4FB]' : 'text-[#6B5A48] dark:text-[#B8A992]'}`}
                        title={t('para.highlight')}
                      >
                        <Highlighter className="w-4 h-4" />
                      </button>

                      {/* Note personnelle sur ce paragraphe */}
                      <button
                        onClick={(e) => { e.stopPropagation(); setNoteEditor({ idx: pIdx, value: annotations[annKey(activeChapter.id, pIdx)]?.note || '' }); }}
                        className={`font-black hover:text-[#7C3AED] ${annotations[annKey(activeChapter.id, pIdx)]?.note ? 'text-[#7C3AED] dark:text-[#B9A2F1]' : 'text-[#6B5A48] dark:text-[#B8A992]'}`}
                        title={t('para.addNote')}
                      >
                        <StickyNote className="w-4 h-4" />
                      </button>

                      <div className="w-px h-3 bg-[#ECE7F3] dark:bg-[#3A2F27]" />

                      {/* Sparkles icon to trigger Lyricard builder creator */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openLyricardCreator(pText);
                        }}
                        className="text-[#6B5A48] dark:text-[#B8A992] hover:text-[#7C3AED] font-black cursor-pointer"
                        title={t('para.createCard')}
                      >
                        <Sparkles className="w-4 h-4 hover:scale-110 transition-transform" />
                      </button>
                    </div>
                  )}

                  {para.image ? (
                    <img src={para.image} alt="" loading="lazy" className="plume-chapter-img" />
                  ) : (
                    <p
                      style={para.align ? { textAlign: para.align } : undefined}
                      className={`whitespace-pre-wrap break-words${pIdx === 0 && !para.align ? ' plume-dropcap' : ''}`}
                      dangerouslySetInnerHTML={{ __html: para.html }}
                    />
                  )}
                  
                  {/* Discreet indicator if this is a highly liked passage */}
                  {!isImmersive && !isCinemaMode && plikes >= 10 && (
                    <span className="text-[11px] font-extrabold text-[#241A14] bg-[#EBE4FB] border border-[#ECE7F3] px-2.5 py-0.5 rounded-full mt-2 inline-block select-none -rotate-1 font-sans">
                      {t('para.popular', { count: formatNumber(plikes) })}
                    </span>
                  )}
                </div>
              );
            })}
          </article>
          <SoundtrackPlayer
            chapterId={activeChapter.id}
            cues={activeChapter.soundtrack}
            shownCount={paragraphs.length}
            originalCount={originalParagraphs.length}
            ducked={isSpeaking}
            isOwn={isOwnStory}
            colors={{ bg: T.bg, fg: T.fg, accent: T.accent, line: T.line }}
          />

          {/* STATIC FLOATING PARTICLE REACTION EMITTER */}
          <div className="relative h-1 select-none pointer-events-none">
            {floatingEmojis.map((fe) => (
              <span
                key={fe.id}
                className="absolute text-2xl animate-float-up pointer-events-none"
                style={{ 
                  left: `${fe.x}%`, 
                  bottom: `0px` 
                }}
              >
                {fe.emoji}
              </span>
            ))}
          </div>

          {/* REACTION PRESETS BAR PANEL (HIDDEN IN IMMERSIVE) */}
          {!isImmersive && (
            <div className="mt-8 pt-5 border-t-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] flex flex-col items-center gap-3">
              <span className="plume-hand text-[20px] text-[#6B5A48] dark:text-[#B8A992] -rotate-1">{t('reactions.title')}</span>
              <div id="discrete-reactions-bar" className="flex items-center space-x-1 bg-[#FBF7EF] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] p-1.5 rounded-full select-none">
                {[
                  { emoji: '💡', label: t('reactions.inspiring') },
                  { emoji: '🎨', label: t('reactions.poetic') },
                  { emoji: '🔥', label: t('reactions.epic') },
                  { emoji: '✍️', label: t('reactions.genius') },
                  { emoji: '😮', label: t('reactions.surprising') },
                  { emoji: '❤️', label: t('reactions.passion') }
                ].map((item) => (
                  <button
                    key={item.emoji}
                    id={`reaction-emoji-${item.emoji}`}
                    onClick={() => {
                        launchEmoji(item.emoji);
                    }}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-[#EBE4FB]/60 dark:hover:bg-[#3A2F27] text-lg transition scale-100 hover:scale-120 hover:-rotate-3 active:scale-95 cursor-pointer block text-center"
                    title={item.label}
                  >
                    <span>{item.emoji}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* FIN DE CHAPITRE : le moment d'émotion maximale mérite mieux qu'un
              simple bouton — transition soignée vers la suite, ou célébration
              quand le livre est terminé. */}
          <div className="mt-12 rounded-[22px] border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FBF7EF] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] shadow-[0_2px_12px_rgba(124,58,237,0.08)] p-6 text-center space-y-3 select-none">
            <LicenseNotice license={story.license} author={story.authorName} date={story.publishDate} />
            {activeChapterIndex < story.chapters.length - 1 ? (
              <>
                <p className="plume-hand text-[22px] text-[#6A2FCF] dark:text-[#9B78EA] -rotate-2 leading-none">
                  {t('end.chapterEnd', { n: activeChapterIndex + 1, total: story.chapters.length })}
                </p>
                {!isOwnStory && (
                  <div>
                  <button
                    id="end-of-chapter-like"
                    onClick={() => toggleChapterLike(activeChapter)}
                    aria-pressed={activeChapterLiked}
                    className={`mx-auto px-5 min-h-[44px] rounded-full border-[1.5px] text-[14px] font-extrabold transition inline-flex items-center justify-center gap-2 ${activeChapterLiked ? 'bg-[#9B78EA]/15 text-[#6A2FCF] dark:text-[#B9A2F1] border-[#9B78EA]' : 'bg-[#FBF7EF] dark:bg-transparent text-[#241A14] dark:text-[#F1E8DA] border-[#9B78EA] hover:bg-[#EBE4FB] dark:hover:bg-[#3A2F27]'}`}
                  >
                    <Heart className={`w-5 h-5 ${activeChapterLiked ? 'fill-[#7C3AED] text-[#7C3AED]' : 'text-[#7C3AED] dark:text-[#B9A2F1]'}`} />
                    <span>{activeChapterLiked ? t('end.likedChapter') : t('end.likeChapter')}</span>
                    <span className="opacity-70">{formatNumber(chapterLikeCount(activeChapter))}</span>
                  </button>
                  </div>
                )}
                <button
                  id="end-of-chapter-next"
                  onClick={() => setActiveChapterIndex(activeChapterIndex + 1)}
                  className="w-full sm:w-auto sm:min-w-[260px] mx-auto px-6 min-h-[48px] rounded-full bg-[#9B78EA] text-[#241A14] border border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] text-[14px] font-extrabold active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition flex items-center justify-center gap-2"
                >
                  <span className="truncate max-w-[220px]">
                    {story.chapters[activeChapterIndex + 1]?.title ? t('end.nextChapterTitled', { title: story.chapters[activeChapterIndex + 1].title }) : t('end.nextChapter')}
                  </span>
                  <ChevronRight className="rtl:rotate-180 w-4 h-4 flex-shrink-0" />
                </button>
              </>
            ) : (
              <>
                <p className="text-3xl leading-none">🎉</p>
                <h4 className="font-serif text-[22px] font-bold tracking-[-0.02em] leading-tight">
                  {t('end.finished', { title: story.title })}
                </h4>
                <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] max-w-sm mx-auto leading-relaxed">
                  {t('end.thanks', { author: story.authorName || t('end.theAuthor') })}
                </p>
                {!isOwnStory && (
                  <button
                    id="end-of-book-chapter-like"
                    onClick={() => toggleChapterLike(activeChapter)}
                    aria-pressed={activeChapterLiked}
                    className={`mx-auto px-5 min-h-[44px] rounded-full border-[1.5px] text-[14px] font-extrabold transition inline-flex items-center justify-center gap-2 ${activeChapterLiked ? 'bg-[#9B78EA]/15 text-[#6A2FCF] dark:text-[#B9A2F1] border-[#9B78EA]' : 'bg-[#FBF7EF] dark:bg-transparent text-[#241A14] dark:text-[#F1E8DA] border-[#9B78EA] hover:bg-[#EBE4FB] dark:hover:bg-[#3A2F27]'}`}
                  >
                    <Heart className={`w-5 h-5 ${activeChapterLiked ? 'fill-[#7C3AED] text-[#7C3AED]' : 'text-[#7C3AED] dark:text-[#B9A2F1]'}`} />
                    <span>{activeChapterLiked ? t('end.likedChapter') : t('end.likeChapter')}</span>
                    <span className="opacity-70">{formatNumber(chapterLikeCount(activeChapter))}</span>
                  </button>
                )}
                {!isOwnStory && (
                  <div className="flex items-center justify-center gap-3 pt-1">
                    <button
                      id="end-of-book-like"
                      onClick={() => onToggleStoryLike(story.id)}
                      className={`px-5 min-h-[44px] whitespace-nowrap shrink-0 rounded-full border border-[#ECE7F3] text-[13px] font-extrabold transition ${isLiked ? 'bg-[#EBE4FB] text-[#241A14]' : 'bg-[#9B78EA] text-[#241A14] shadow-[0_2px_12px_rgba(124,58,237,0.08)]'}`}
                    >
                      {isLiked ? t('end.likedBook') : t('end.likeBook')}
                    </button>
                    {!isOwnStory && !isAnonymousAuthorId(story.authorId) && (
                    <button
                      id="end-of-book-follow"
                      onClick={() => onFollowAuthor(story.authorId)}
                      aria-pressed={isFollowing}
                      className={`px-5 min-h-[44px] rounded-full border border-[#ECE7F3] dark:border-[#F1E8DA] text-[13px] font-extrabold transition inline-flex items-center gap-1.5 ${isFollowing ? 'bg-[#EFE6D6] dark:bg-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA]' : 'bg-[#FBF7EF] dark:bg-transparent text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#EFE6D6] dark:hover:bg-[#3A2F27]'}`}
                    >
                      {isFollowing ? <><Check className="w-3.5 h-3.5" aria-hidden />{t('author.following')}</> : t('end.follow', { author: story.authorName || t('end.theAuthor') })}
                    </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* « Les lecteurs ont aussi aimé » (reco Phase 2) — masquée si vide. */}
          {!isImmersive && !isOwnStory && (
            <SimilarStories storyId={story.id} onSelect={onSelectStory} />
          )}
          {/* Espace libre sous le texte : le lecteur audio flottant ne masque plus les dernières lignes. */}
          {audiobookEnabled && <div aria-hidden="true" style={{ height: 140 }} />}

          {/* Navigation between chapters */}
          <div className="mt-12 pt-8 border-t-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] flex flex-col sm:flex-row items-center justify-between gap-4 select-none">
            <button
              id="prev-chapter-btn"
              disabled={activeChapterIndex === 0}
              onClick={() => setActiveChapterIndex(activeChapterIndex - 1)}
              className={`flex items-center space-x-1 px-4 min-h-[44px] rounded-full border border-[#ECE7F3] dark:border-[#F1E8DA] bg-[#FBF7EF] dark:bg-transparent text-[13px] font-extrabold select-none cursor-pointer ${
                activeChapterIndex === 0 
                  ? 'opacity-40 cursor-not-allowed' 
                  : 'hover:bg-[#EFE6D6] dark:hover:bg-[#3A2F27]'
              }`}
            >
              <ChevronLeft className="rtl:rotate-180 w-4 h-4" />
              <span>{t('nav.previous')}</span>
            </button>

            {/* Repère de position dans l'œuvre : chapitre courant (le pourcentage
                de lecture a été retiré). */}
            <span className="text-[13px] font-sans font-extrabold px-4 py-1.5 bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3] rounded-full -rotate-2">
              {t('nav.position', { n: activeChapterIndex + 1, total: story.chapters.length })}
            </span>

            <button
              id="next-chapter-btn"
              disabled={activeChapterIndex === story.chapters.length - 1}
              onClick={() => setActiveChapterIndex(activeChapterIndex + 1)}
              className={`flex items-center space-x-1 px-4 min-h-[44px] rounded-full border border-[#ECE7F3] dark:border-[#F1E8DA] bg-[#FBF7EF] dark:bg-transparent text-[13px] font-extrabold select-none cursor-pointer ${
                activeChapterIndex === story.chapters.length - 1 
                  ? 'opacity-40 cursor-not-allowed' 
                  : 'hover:bg-[#EFE6D6] dark:hover:bg-[#3A2F27]'
              }`}
            >
              <span>{t('nav.next')}</span>
              <ChevronRight className="rtl:rotate-180 w-4 h-4" />
            </button>
          </div>

          {/* Author follow Card & Engagement buttons (HIDDEN IN IMMERSIVE) */}
          {!isImmersive && (
            <div className="mt-10 p-5 rounded-[20px] bg-[#FBF7EF] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] flex flex-col sm:flex-row items-center justify-between gap-4">
              
              <div className="flex items-center space-x-3 text-start">
                {isAnonymousAuthorId(story.authorId) ? <AnonymousAvatar className="w-10 h-10" iconClassName="w-4 h-4" /> : <UserFrame userId={story.authorId}>
                <img
                  src={story.authorAvatar}
                  alt={story.authorName}
                  onClick={() => onViewProfile ? onViewProfile(story.authorId) : onOpenDiscussion(story.authorId)}
                  className="w-10 h-10 rounded-full object-cover ring-[1.5px] ring-[#241A14] dark:ring-[#F1E8DA] cursor-pointer hover:scale-105 transition-transform"
                  referrerPolicy="no-referrer"
                  title={t('author.viewProfile')}
                />
                </UserFrame>}
                <div>
                  <div className="flex items-center space-x-1">
                    <span 
                      onClick={() => onViewProfile ? onViewProfile(story.authorId) : onOpenDiscussion(story.authorId)}
                      className="font-serif font-bold text-[16px] tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] hover:underline underline-offset-4 cursor-pointer transition-colors"
                      title={t('author.viewProfile')}
                    >
                      {story.authorName}
                    </span>
                    {story.authorVerified && (
                      <span className="bg-[#7C3AED] text-white rounded-full p-0.5 text-[8px] font-bold">✓</span>
                    )}
                  </div>
                  <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] font-sans font-medium mt-0.5">{t('author.genre', { genre: labelGenre(story.genre) })}</p>
                </div>
              </div>

              <div className="flex items-center space-x-2 w-full sm:w-auto justify-end">
                {!isAnonymousAuthorId(story.authorId) && !isOwnStory && <button
                  id="reader-follow-author-btn"
                  onClick={() => onFollowAuthor(story.authorId)}
                  className={`px-4 min-h-[44px] whitespace-nowrap shrink-0 rounded-full border border-[#ECE7F3] text-[13px] font-extrabold transition-all flex items-center space-x-1 ${
                    isFollowing
                      ? 'bg-[#EFE6D6] dark:bg-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA]'
                      : 'bg-[#9B78EA] text-[#241A14] shadow-[0_2px_12px_rgba(124,58,237,0.08)]'
                  }`}
                >
                  {isFollowing ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{t('author.following')}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('author.follow')}</span>
                    </>
                  )}
                </button>}

                {/* Coeur de la liseuse = « j'aime » du CHAPITRE en cours (le like du
                    livre reste en fin de livre ; le total est dans la fiche). */}
                {!isOwnStory && <button
                  id="reader-like-story-btn"
                  onClick={() => toggleChapterLike(activeChapter)}
                  aria-pressed={activeChapterLiked}
                  className={`px-3 min-h-[44px] rounded-full border-[1.5px] transition-all cursor-pointer flex items-center gap-1 text-[12px] font-extrabold ${
                    activeChapterLiked
                      ? 'bg-[#9B78EA]/15 text-[#6A2FCF] dark:text-[#9B78EA] border-[#9B78EA]'
                      : 'bg-[#FBF7EF] dark:bg-[#14100D] text-[#6B5A48] dark:text-[#B8A992] border-[#CDBFAE] dark:border-[#3A2F27] hover:text-[#6A2FCF]'
                  }`}
                  title={activeChapterLiked ? t('end.likedChapter') : t('end.likeChapter')}
                  aria-label={activeChapterLiked ? t('end.likedChapter') : t('end.likeChapter')}
                >
                  <Heart className={`w-3.5 h-3.5 ${activeChapterLiked ? 'fill-[#7C3AED] text-[#7C3AED]' : ''}`} />
                  <span>{formatNumber(chapterLikeCount(activeChapter))}</span>
                </button>}

                <button
                  id="reader-fav-story-btn"
                  onClick={() => onToggleFavorite(story.id)}
                  className={`px-3 min-h-[44px] rounded-full border-[1.5px] transition-all cursor-pointer flex items-center gap-1 text-[12px] font-extrabold ${
                    isFavorited
                      ? 'bg-[#EBE4FB] text-[#7C3AED] border-[#7C3AED]'
                      : 'bg-[#FBF7EF] dark:bg-[#14100D] text-[#6B5A48] dark:text-[#B8A992] border-[#CDBFAE] dark:border-[#3A2F27] hover:text-[#7C3AED]'
                  }`}
                  title={isFavorited ? t('actions.unfavorite') : t('actions.favorite')}
                >
                  <Star className={`w-3.5 h-3.5 ${isFavorited ? 'fill-[#7C3AED] text-[#7C3AED]' : ''}`} />
                  <span>{formatNumber(story.favoritesCount || 0)}</span>
                </button>

                {/* Notation 1 à 5 (moyenne réelle recalculée côté serveur) */}
                <div id="reader-rating" className="flex shrink-0 items-center gap-0.5 px-3 min-h-[44px] rounded-full border-[1.5px] bg-[#FBF7EF] dark:bg-[#14100D] border-[#CDBFAE] dark:border-[#3A2F27]" title={t('actions.rate')}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      id={`reader-rate-${n}`}
                      onClick={() => onRateStory(story.id, n)}
                      className="cursor-pointer leading-none"
                      title={t('actions.rateN', { n })}
                    >
                      <Star className={`w-3.5 h-3.5 ${n <= userRating ? 'fill-[#F5B941] text-[#F5B941]' : 'text-[#8A7A68] hover:text-[#EBE4FB]'}`} />
                    </button>
                  ))}
                  <span className="text-[12px] font-extrabold text-[#6B5A48] dark:text-[#B8A992] ms-1 whitespace-nowrap">{formatNumber(story.rating || 0, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>
                </div>
              </div>

            </div>
          )}

          {/* PERSONAL LIBRARY STATUS CONTROLLER (HIDDEN IN IMMERSIVE) */}
          {!isImmersive && (
            <div className="mt-5 bg-[#EFE6D6] dark:bg-[#1E1814] border-[1.5px] border-[#CDBFAE] dark:border-[#3A2F27] p-4 rounded-[20px] flex flex-col sm:flex-row items-center justify-between gap-3 text-start">
              <div className="max-w-xs">
                <span className="font-serif text-[17px] font-bold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] block">{t('shelf.title')}</span>
                <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] mt-0.5 leading-snug">{t('shelf.desc')}</p>
              </div>
              
              <div className="grid grid-cols-3 sm:flex items-center gap-1.5 w-full sm:w-auto select-none">
                <button
                  id="toggle-lib-reading-btn"
                  onClick={() => onToggleCurrentlyReading(story.id)}
                  className={`px-2.5 min-h-[44px] rounded-full text-[12px] font-bold border-[1.5px] transition flex items-center justify-center gap-1 whitespace-nowrap ${
                    currentlyReading.includes(story.id)
                      ? 'bg-[#7C3AED] text-[#FBF7EF] border-[#ECE7F3] font-extrabold'
                      : 'bg-[#FBF7EF] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] border-[#CDBFAE] dark:border-[#3A2F27] hover:border-[#ECE7F3]'
                  }`}
                >
                  <span>{t('shelf.reading')}</span>
                </button>

                <button
                  id="toggle-lib-completed-btn"
                  onClick={() => onToggleCompletedStories(story.id)}
                  className={`px-2.5 min-h-[44px] rounded-full text-[12px] font-bold border-[1.5px] transition flex items-center justify-center gap-1 whitespace-nowrap ${
                    completedStories.includes(story.id)
                      ? 'bg-[#7C3AED] text-[#FBF7EF] border-[#ECE7F3] font-extrabold'
                      : 'bg-[#FBF7EF] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] border-[#CDBFAE] dark:border-[#3A2F27] hover:border-[#ECE7F3]'
                  }`}
                >
                  <span>{t('shelf.completed')}</span>
                </button>

                <button
                  id="toggle-lib-read-later-btn"
                  onClick={() => onToggleReadLater(story.id)}
                  className={`px-2.5 min-h-[44px] rounded-full text-[12px] font-bold border-[1.5px] transition flex items-center justify-center gap-1 whitespace-nowrap ${
                    readLater.includes(story.id)
                      ? 'bg-[#7C3AED] text-[#FBF7EF] border-[#ECE7F3] font-extrabold'
                      : 'bg-[#FBF7EF] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] border-[#CDBFAE] dark:border-[#3A2F27] hover:border-[#ECE7F3]'
                  }`}
                >
                  <span>{t('shelf.later')}</span>
                </button>
              </div>
            </div>
          )}

          {/* LOWER INTERACTIVE DRAWERS TRIGGER PANEL (HIDDEN IN IMMERSIVE) */}
          {!isImmersive && (
            <div className="mt-5 grid grid-cols-2 gap-3 pt-4">
              <button
                id="drawer-chapters-btn"
                onClick={() => setIsChaptersOpen(true)}
                className="flex items-center justify-center space-x-2 min-h-[48px] px-4 bg-[#FBF7EF] dark:bg-[#1E1814] hover:bg-[#EFE6D6] dark:hover:bg-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-full text-[13px] font-extrabold transition-all cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>{t('bottom.index', { count: formatNumber(story.chapters.length) })}</span>
              </button>
              
              <button
                id="drawer-comments-btn"
                onClick={() => setIsCommentsOpen(true)}
                className="flex items-center justify-center space-x-2 min-h-[48px] px-4 bg-[#9B78EA] text-[#241A14] border border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] rounded-full text-[13px] font-extrabold transition-all active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t('bottom.comments', { count: formatNumber(countWithReplies(chapterComments)) })}</span>
              </button>
            </div>
          )}

          {/* Bas de chaque chapitre : sortir du livre sans remonter tout en haut. */}
          <div className="mt-6 pb-4 flex justify-center">
            <button
              id="end-of-book-exit"
              onClick={onBack}
              className="min-h-[48px] px-6 inline-flex items-center gap-2 rounded-full bg-[#241A14] dark:bg-[#F1E8DA] text-[#FBF7EF] dark:text-[#241A14] text-[14px] font-extrabold transition hover:brightness-110"
            >
              <ArrowLeft className="rtl:rotate-180 w-4 h-4" />
              <span>{t('end.exitBook')}</span>
            </button>
          </div>


        </main>

      </div>


      {/* ==================== SCREEN 3: STANDARD COMMENT SHEET DRAWERS ==================== */}
      {isCommentsOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-stretch lg:justify-end animate-fade-in text-start">
          <div 
            className="absolute inset-0 bg-[#241A14]/50 transition-opacity"
            onClick={() => { setIsCommentsOpen(false); setCommentParagraph(null); }}
          />
          
          <div className="relative w-full max-w-xl bg-[#FAF8FD] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] rounded-t-[28px] lg:rounded-t-none lg:rounded-s-[22px] border-[1.5px] border-b-0 lg:border-e-0 border-[#ECE7F3] dark:border-[#3A2F27] flex flex-col h-[82vh] lg:h-full lg:max-w-md transition-transform animate-slide-up overflow-hidden">
            <div className="w-12 h-1.5 bg-[#241A14]/35 dark:bg-[#F1E8DA]/30 rounded-full mx-auto my-3 pointer-events-none" />

            <div className="px-5 pb-3 border-b-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] flex items-center justify-between gap-3 font-sans">
              <div className="min-w-0 flex-1 text-start">
                <span className="plume-hand text-[18px] text-[#6A2FCF] dark:text-[#9B78EA] -rotate-1 inline-block leading-none">{commentParagraph === null ? t('comments.aboutChapter') : t('comments.paragraphN', { n: commentParagraph + 1 })}</span>
                <h3 className="font-serif font-bold text-[22px] tracking-[-0.03em] mt-0.5">
                  {t('comments.title', { count: formatNumber(countWithReplies(drawerComments)) })}
                </h3>
                {commentParagraph !== null && (
                  <>
                    <p className="text-[13px] font-serif text-[#6B5A48] dark:text-[#B8A992] mt-1 line-clamp-2 italic max-w-xs">« {plainFromHtml(paragraphs[commentParagraph]?.html || '').slice(0, 140)} »</p>
                    <button onClick={() => { setCommentParagraph(null); setActiveReplyBox(null); }} className="text-[13px] font-bold text-[#7C3AED] dark:text-[#B9A2F1] underline underline-offset-4 mt-1">{t('comments.viewAll', { count: formatNumber(chapterComments.length) })}</button>
                  </>
                )}
              </div>
              
              <button
                id="close-comments-drawer"
                onClick={() => { setIsCommentsOpen(false); setCommentParagraph(null); }}
                className="shrink-0 whitespace-nowrap px-4 min-h-[44px] rounded-full border border-[#ECE7F3] dark:border-[#F1E8DA] bg-[#FBF7EF] dark:bg-transparent text-[13px] font-extrabold"
              >
                {t('common:close')}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 pb-20 scrollbar-none">
              {drawerComments.length === 0 ? (
                <div className="text-center py-16 px-4">
                  <div className="w-14 h-14 rounded-full bg-[#EBE4FB] border border-[#ECE7F3] flex items-center justify-center mx-auto mb-3 -rotate-6">
                    <MessageCircle className="w-6 h-6 text-[#241A14]" />
                  </div>
                  <h4 className="font-serif font-bold text-[18px] tracking-[-0.02em]">{t('comments.emptyTitle')}</h4>
                  <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] mt-1 max-w-xs mx-auto">
                    {t('comments.emptyDesc')}
                  </p>
                </div>
              ) : (
                drawerComments.map((com) => (
                  <div key={com.id} data-comment-id={com.id} className={`rounded-[18px] transition-shadow duration-700 ${highlightCommentId === com.id ? 'ring-2 ring-[#7C3AED] ring-offset-2 ring-offset-[#FAF8FD] dark:ring-offset-[#14100D]' : ''}`}>
                  <CommentBannerFrame bannerId={com.commentBanner} className="p-4 rounded-[18px] text-start space-y-2" plainClassName="bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#CDBFAE] dark:border-[#3A2F27]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <CommentAuthor
                          userId={com.userId}
                          username={com.username}
                          avatar={com.avatar}
                          title={t('author.viewProfile')}
                          onOpen={() => {
                            if (onViewProfile) {
                              onViewProfile(com.userId);
                            } else {
                              onOpenDiscussion(com.userId);
                            }
                            setIsCommentsOpen(false);
                          }}
                        />
                      </div>
                      <span className="plume-hand text-[16px] text-[#8A7A68]">
                        {formatDate(com.date)}
                      </span>
                    </div>

                    <p className="text-[14px] text-[#241A14] dark:text-[#F1E8DA] whitespace-pre-line leading-relaxed">
                      {com.content}
                    </p>

                    <div className="flex items-center justify-between text-[12px] font-bold text-[#7C3AED] dark:text-[#B9A2F1] pt-2 border-t border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                      <button
                        onClick={() => onLikeComment(com.id)}
                        className={`flex items-center space-x-1 min-h-[36px] hover:text-[#6A2FCF] transition-colors ${com.likedByMe ? 'font-black text-[#6A2FCF] dark:text-[#9B78EA]' : ''}`}
                      >
                        <Heart className="w-3.5 h-3.5" />
                        <span>{t('comments.likes', { count: formatNumber(com.likes) })}</span>
                      </button>

                      <div className="flex items-center space-x-3">
                        <button
                          onClick={() => setActiveReplyBox(activeReplyBox === com.id ? null : com.id)}
                          className="hover:underline"
                        >
                          {t('comments.reply')}
                        </button>

                        {currentUser.id !== com.userId && (
                          <button onClick={() => openReport('COMMENT', com.id)} className="text-[#6B5A48] dark:text-[#B8A992] hover:underline underline-offset-4 font-bold" aria-label={t('comments.report')}>
                            {t('comments.report')}
                          </button>
                        )}
                        {(currentUser.id === com.userId || currentUser.id === story.authorId || currentUser.role === 'Administrateur') && (
                          <button
                            onClick={async () => { if (await confirmDelete(t('common:confirmDelete.comment'))) onDeleteComment(com.id); }}
                            className="text-[#6B5A48] dark:text-[#B8A992] hover:underline underline-offset-4 font-bold"
                          >
                            {t('common:delete')}
                          </button>
                        )}
                      </div>
                    </div>

                    {com.replies.length > 0 && (
                      <div className="ms-4 ps-3 border-s-[1.5px] border-[#ECE7F3]/40 dark:border-[#3A2F27] space-y-2 mt-2 pt-1">
                        {com.replies.map((rep) => (
                          <CommentBannerFrame key={rep.id} bannerId={rep.commentBanner} className="text-start text-[13px] space-y-0.5 rounded-xl" plainClassName="">
                            <div className={rep.commentBanner ? 'p-2' : ''}>
                              <LegendName userId={rep.userId} name={rep.username} baseClassName="font-bold" />
                              <p className="text-[#6B5A48] dark:text-[#B8A992]">{rep.content}</p>
                              {/* Repondre a une reponse : meme fil, avec la mention du pseudo. */}
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveReplyBox(com.id);
                                  const tag = `@${rep.username} `;
                                  setReplyText((prev) => ({ ...prev, [com.id]: (prev[com.id] || '').startsWith(tag) ? prev[com.id] : tag + (prev[com.id] || '') }));
                                }}
                                className="mt-0.5 min-h-[32px] text-[12px] font-bold text-[#7C3AED] dark:text-[#B9A2F1] hover:underline"
                              >
                                {t('comments.reply')}
                              </button>
                            </div>
                          </CommentBannerFrame>
                        ))}
                      </div>
                    )}

                    {activeReplyBox === com.id && (
                      <div className="flex items-center space-x-2 mt-2 pt-2">
                        <input
                          type="text"
                          placeholder={t('comments.replyPlaceholder')}
                          value={replyText[com.id] || ''}
                          onChange={(e) => setReplyText({ ...replyText, [com.id]: e.target.value })}
                          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); handleReplySubmit(com.id); } }}
                          enterKeyHint="send"
                          className="text-[14px] bg-[#FAF8FD] dark:bg-[#14100D] border-[1.5px] border-[#CDBFAE] dark:border-[#3A2F27] rounded-[14px] px-3 min-h-[44px] focus:outline-none focus:ring-2 focus:ring-[#7C3AED] w-full"
                        />
                        <button
                          onClick={() => handleReplySubmit(com.id)}
                          className="bg-[#7C3AED] text-[#FBF7EF] rounded-full px-4 min-h-[44px] text-[13px] font-extrabold whitespace-nowrap shrink-0"
                        >
                          {t('comments.post')}
                        </button>
                      </div>
                    )}

                  </CommentBannerFrame>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleCommentSubmit} className="absolute bottom-0 inset-x-0 p-4 bg-[#EFE6D6] dark:bg-[#1E1814] border-t-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27]">
              <div className="flex items-end space-x-2 max-w-xl mx-auto">
                <textarea
                  value={newCommentText}
                  onChange={(e) => setNewCommentText(e.target.value)}
                  placeholder={t('comments.placeholder')}
                  rows={2}
                  className="flex-1 bg-[#FBF7EF] dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-[14px] p-3 text-[14px] focus:outline-none focus:ring-2 focus:ring-[#7C3AED] resize-none"
                />
                <button
                  type="submit"
                  disabled={!newCommentText.trim()}
                  className={`bg-[#9B78EA] text-[#241A14] border border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] text-[13px] font-extrabold px-4 min-h-[44px] rounded-full transition flex items-center space-x-1 ${
                    !newCommentText.trim() ? 'opacity-40 cursor-not-allowed' : ''
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('comments.publish')}</span>
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* ==================== SCREEN 4: CHAPTERS SUMMARY INDEX ==================== */}
      {isChaptersOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-stretch lg:justify-end animate-fade-in text-start">
          <div 
            className="absolute inset-0 bg-[#241A14]/50 transition-opacity"
            onClick={() => setIsChaptersOpen(false)}
          />
          
          <div className="relative w-full max-w-xl bg-[#FAF8FD] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] rounded-t-[28px] lg:rounded-t-none lg:rounded-s-[22px] border-[1.5px] border-b-0 lg:border-e-0 border-[#ECE7F3] dark:border-[#3A2F27] flex flex-col h-[70vh] lg:h-full lg:max-w-md transition-transform animate-slide-up overflow-hidden">
            <div className="w-12 h-1.5 bg-[#241A14]/35 dark:bg-[#F1E8DA]/30 rounded-full mx-auto my-3 pointer-events-none" />

            <div className="px-5 pb-3 border-b-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] flex items-center justify-between">
              <div className="text-start">
                <span className="plume-hand text-[18px] text-[#6A2FCF] dark:text-[#9B78EA] -rotate-1 inline-block leading-none">{t('toc.subtitle')}</span>
                <h3 className="font-serif font-bold text-[22px] tracking-[-0.03em] mt-0.5">
                  {t('toc.title', { count: formatNumber(story.chapters.length) })}
                </h3>
              </div>
              
              <button
                onClick={() => setIsChaptersOpen(false)}
                className="px-4 min-h-[44px] rounded-full border border-[#ECE7F3] dark:border-[#F1E8DA] bg-[#FBF7EF] dark:bg-transparent text-[13px] font-extrabold cursor-pointer"
              >
                {t('common:close')}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-1.5 pb-12 scrollbar-none">
              {story.chapters.map((ch, idx) => {
                const isSelected = activeChapterIndex === idx;
                const isRead = readChapters.includes(ch.id) || fullyReadRef.current.has(ch.id);
                const isStarted = !isRead && (isSelected || visitedChapters.includes(ch.id));
                // En-tête de TOME : inséré au changement de tome entre deux
                // chapitres consécutifs (uniquement si l'œuvre a des tomes).
                const tomeHeader = tomesById.size > 0 && ch.tomeId !== (story.chapters[idx - 1]?.tomeId ?? null)
                  ? (ch.tomeId ? (tomesById.get(ch.tomeId)?.title || t('toc.tome')) : t('toc.noTome'))
                  : null;
                return (
                  <React.Fragment key={ch.id}>
                  {tomeHeader && (
                    <div className="pt-3 pb-1 px-1 first:pt-0">
                      <span className="font-serif text-[16px] font-bold italic text-[#7C3AED] dark:text-[#B9A2F1]">{tomeHeader}</span>
                    </div>
                  )}
                  <button
                    onClick={() => {
                      setActiveChapterIndex(idx);
                      setIsChaptersOpen(false);
                    }}
                    className={`w-full text-start p-3.5 min-h-[48px] rounded-[14px] text-[14px] font-bold flex items-center justify-between transition-all cursor-pointer border-[1.5px] ${
                      isSelected 
                        ? 'bg-[#7C3AED] text-[#FBF7EF] border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)]' 
                        : 'border-transparent hover:bg-[#EFE6D6] dark:hover:bg-[#1E1814]'
                    }`}
                  >
                    <div className="flex items-center space-x-3 min-w-0 pe-2">
                      <span className="font-serif text-[15px] font-bold opacity-60 flex-shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate">{ch.title}</span>
                      <span className="text-[12px] font-medium opacity-70 flex-shrink-0">{formatMinutes(chapterMinutes(ch))}</span>
                    </div>
                    {isRead ? (
                      <span className="text-[11px] bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3] px-2.5 py-0.5 rounded-full font-extrabold flex items-center space-x-0.5 rotate-[-3deg]">
                        <Check className="w-3 h-3 stroke-[3]" />
                        <span>{t('toc.read')}</span>
                      </span>
                    ) : isStarted ? (
                      <span className="text-[12px] font-bold whitespace-nowrap">{t('toc.started')}</span>
                    ) : (
                      <span className="text-[12px] opacity-60 font-bold whitespace-nowrap">{t('toc.unread')}</span>
                    )}
                  </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== SCREEN 6: EXTRA BEAUTIFUL GENIUS-STYLE LYRICARD MODAL ==================== */}
      {isLyricardOpen && (
        <div className="fixed inset-0 z-55 flex items-center justify-center animate-fade-in p-4 text-start">
          <div className="absolute inset-0 bg-[#241A14]/70" onClick={() => setIsLyricardOpen(false)} />
          
          <div className="relative w-full max-w-4xl bg-[#FAF8FD] dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA] rounded-[24px] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none p-6 md:p-8 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
            
            {/* Header title */}
            <div className="flex justify-between items-start gap-3 mb-6">
              <div className="min-w-0">
                <span className="plume-hand -rotate-1 inline-block text-[18px] text-[#6A2FCF] dark:text-[#9B78EA]">{t('card.kicker')}</span>
                <h3 className="text-[22px] font-serif font-bold flex items-center gap-1.5 text-[#241A14] dark:text-[#F1E8DA]">
                  <Sparkles className="w-5 h-5 text-[#7C3AED] dark:text-[#B9A2F1]" />
                  <span>{t('card.title')}</span>
                </h3>
              </div>
              <button
                onClick={() => setIsLyricardOpen(false)}
                className="min-h-[44px] px-4 shrink-0 whitespace-nowrap bg-[#FBF7EF] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-full text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA] cursor-pointer"
              >
                {t('common:close')}
              </button>
            </div>

            {/* Split layout: left preview, right customizer panel */}
            <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 md:grid-cols-2 content-start gap-8 pb-4 scrollbar-none px-1">
              
              {/* Left Column: Live render card using responsive canvas */}
              <div className="flex flex-col items-center justify-center shrink-0 bg-[#F5F2FD] dark:bg-[#1E1814] p-4 rounded-[20px] border border-[#ECE7F3] dark:border-[#3A2F27] space-y-3">
                <div className="w-full flex items-center justify-between text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992]">
                  <span>{t('card.preview')}</span>
                  <button
                    type="button"
                    onClick={() => drawPlumeCard(previewCanvasRef.current)}
                    className="px-2.5 py-1 rounded-full min-h-[36px] border border-[#ECE7F3] bg-[#FBF7EF] text-[#241A14] dark:bg-[#1E1814] dark:text-[#F1E8DA] transition"
                  >
                    {t('card.refresh')}
                  </button>
                </div>

                <canvas 
                  ref={previewCanvasRef}
                  width={800}
                  height={800}
                  className="block w-full max-w-[360px] h-auto aspect-square shrink-0 rounded-2xl shadow-[0_4px_16px_rgba(124,58,237,0.12)] border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#14100D] animate-fade-in"
                />
              </div>

              {/* Right Column: Interactive options panel */}
              <div className="space-y-4 text-start flex flex-col justify-between">
                <div className="space-y-4">
                  {/* Text customization box */}
                  <div>
                    <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">
                      {t('card.content')}
                    </label>
                    <textarea
                      value={lyricText}
                      onChange={(e) => setLyricText(e.target.value)}
                      maxLength={copyProtected ? SHORT_QUOTE_MAX_CHARS : 350}
                      rows={3}
                      className="w-full text-[14px] p-3 rounded-xl border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#1E1814]/60 text-[#241A14] dark:text-[#F1E8DA] font-serif leading-relaxed focus:ring-2 focus:ring-[#7C3AED] outline-none resize-none"
                    />
                  </div>

                  {/* Background Selection option presets */}
                  <div>
                    <label className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-2 flex items-center justify-between">
                      <span>{t('card.theme')}</span>
                      <span className="text-[12px] text-[#6A2FCF] dark:text-[#B9A2F1] font-bold">{lyricBg === 'custom' ? t('card.image') : t(`card.bg.${lyricBg}`)}</span>
                    </label>
                    <div className="flex flex-wrap gap-2.5 items-center p-1.5">
                      {PLUMECARD_BGS.map((bg) => (
                        <button
                          key={bg.id}
                          onClick={() => setLyricBg(bg.id as PlumeCardBgType)}
                          style={{ background: `linear-gradient(45deg, ${bg.stops.join(', ')})` }}
                          aria-label={t(`card.bg.${bg.id}`)}
                          aria-pressed={lyricBg === bg.id}
                          className={`w-8 h-8 rounded-full border border-[#ECE7F3] ${lyricBg === bg.id ? 'ring-2 ring-offset-2 ring-offset-[#FAF8FD] dark:ring-offset-[#14100D] ring-[#7C3AED] dark:ring-[#B9A2F1]' : 'hover:scale-105 hover:opacity-90'} transition-all cursor-pointer`}
                          title={t(`card.bg.${bg.id}`)}
                        />
                      ))}

                      <label
                        htmlFor="plumecard-custom-bg"
                        className={`w-8 h-8 rounded-full border border-dashed flex items-center justify-center cursor-pointer transition-all overflow-hidden ${lyricBg === 'custom' ? 'ring-2 ring-offset-2 ring-[#7C3AED] border-[#7C3AED]' : 'border-[#B9A2F1] hover:scale-105'}`}
                        title={t('card.addImage')}
                      >
                        {lyricCustomBg ? (
                          <img src={lyricCustomBg} alt={t('card.customBg')} className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />
                        )}
                      </label>

                      <input
                        id="plumecard-custom-bg"
                        type="file"
                        accept="image/*"
                        onChange={handleLyricCustomBackgroundUpload}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {/* Font Style and alignment */}
                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">
                        {t('card.typography')}
                      </label>
                      <div className="flex flex-wrap gap-1 bg-[#F5F2FD] dark:bg-[#1E1814] p-1 rounded-lg border border-[#ECE7F3] dark:border-[#3A2F27] text-[10px] font-bold">
                        {([
                          { id: 'serif', label: 'Serif' },
                          { id: 'playfair', label: 'Playfair' },
                          { id: 'garamond', label: 'Garamond' },
                          { id: 'cinzel', label: 'Cinzel' },
                          { id: 'poetic', label: t('card.font.poetic') },
                          { id: 'handwritten', label: t('card.font.handwritten') },
                          { id: 'cursive', label: t('card.font.cursive') },
                          { id: 'sans', label: t('card.font.sans') },
                          { id: 'bold', label: 'Impact' },
                          { id: 'mono', label: 'Mono' }
                        ] as { id: PlumeCardFontType; label: string }[]).map((style) => (
                          <button
                            key={style.id}
                            onClick={() => setLyricTextStyle(style.id)}
                            className={`py-1 px-2 rounded-md cursor-pointer text-center text-[11px] ${
                              lyricTextStyle === style.id
                                ? 'bg-[#FAF8FD] dark:bg-[#14100D] text-[#6A2FCF] dark:text-[#B9A2F1] font-black'
                                : 'text-[#6B5A48] dark:text-[#B8A992] hover:text-[#6A2FCF]'
                            }`}
                          >
                            {style.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1.5">
                        {t('card.alignment')}
                      </label>
                      <div className="flex bg-[#F5F2FD] dark:bg-[#1E1814] p-0.5 rounded-lg border border-[#ECE7F3] dark:border-[#3A2F27] text-[12px] font-bold">
                        {(['left', 'center', 'right'] as const).map((align) => (
                          <button
                            key={align}
                            onClick={() => setLyricAlign(align)}
                            className={`flex-1 py-1 rounded-md capitalize cursor-pointer ${
                              lyricAlign === align
                                ? 'bg-[#FAF8FD] dark:bg-[#14100D] text-[#6A2FCF] dark:text-[#B9A2F1] font-black'
                                : 'text-[#6B5A48] dark:text-[#B8A992] font-normal'
                            }`}
                          >
                            {align === 'left' ? t('card.left') : align === 'right' ? t('card.right') : t('card.center')}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Smart auto adjustment info badge replacing manual slider (Goal 2) */}
                  <div className="bg-[#F5F2FD] dark:bg-[#1E1814] p-3.5 rounded-2xl border border-[#ECE7F3] dark:border-[#3A2F27] flex items-start space-x-2.5">
                    <Sparkles className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1] shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <span className="text-[13px] font-bold text-[#6A2FCF] dark:text-[#B9A2F1] block">
                        {t('card.autoLayout')}
                      </span>
                      <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] font-medium leading-relaxed">
                        {t('card.autoLayoutDesc')}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Main action buttons footer */}
                <div className="pt-4 border-t border-[#ECE7F3] dark:border-[#3A2F27] flex items-center gap-3">
                  <button
                    onClick={exportLyricardImage}
                    disabled={exportingLyricard}
                    className="flex-1 min-h-[44px] py-3 px-4 bg-[#7C3AED] hover:bg-[#6A2FCF] disabled:bg-[#B9A2F1] text-[#FAF8FD] rounded-full text-[13px] font-extrabold transition-all cursor-pointer flex items-center justify-center space-x-2 shadow-[0_2px_12px_rgba(124,58,237,0.12)]"
                  >
                    <Download className="w-4 h-4" />
                    <span>{exportingLyricard ? t('card.generating') : t('card.download')}</span>
                  </button>

                  <button
                    onClick={async () => {
                      try {
                        if (!navigator.clipboard) throw new Error('clipboard unavailable');
                        await navigator.clipboard.writeText(`« ${copyProtected ? clampQuote(lyricText) : lyricText} »\n— ${story.title.toUpperCase()} (${t('card.byAuthor', { author: story.authorName })})${isReservedWork ? `\n${copyrightNotice(story.authorName, story.publishDate)}` : ''}`);
                        showToast(t('toast.quoteCopied'));
                      } catch {
                        showToast(t('toast.copyFailed'), 'error');
                      }
                    }}
                    className="w-11 h-11 shrink-0 flex items-center justify-center bg-[#EBE4FB] hover:bg-[#D7C9F7] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA] rounded-full transition cursor-pointer"
                    title={t('card.copy')}
                    aria-label={t('card.copy')}
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      <ReaderToast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}

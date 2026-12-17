/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { confirmDelete } from './ui/ConfirmHost';
import UserFrame from './UserFrame';
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { BookOpen, Download, Trash2, Star, Clock, Users, Compass, Copy, Search, X as CloseIcon, Check, ChevronRight, MoreHorizontal } from 'lucide-react';
import { User, Story } from '../types';
import { getDownloadedBooks, removeDownload, downloadBook, isDownloaded } from '../utils/offline';
import { applyChapterContent, hasStoryContent } from '../utils/storyContent';
import { showToast } from '../utils/native';
import { optimizedImage } from '../utils/imageUrl';
import { VerifiedBadge } from './VerifiedBadge';
import { recommendStories, sortByTrend, weightsForDiscovery, explorationRatioForDiscovery, ScoredStory, seededRandom, isEligible, latestReleaseTime } from '../utils/recommendation';
import { authHeaders } from '../utils/auth';
import { storyShareUrl, shareStoryNative, openShareIntent, ShareNetwork } from '../utils/share';
import { WhatsAppIcon, FacebookIcon, XTwitterIcon, TelegramIcon } from './BrandIcons';
import { localGreeting } from '../utils/greeting';
import { getStoryProgress } from '../utils/readingProgress';
import { generateCoverDataUri } from '../utils/coverImage';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '../i18n/format';
import { labelGenre } from '../i18n/taxonomy';
import { AnchoredMenu } from './home/AnchoredMenu';
import { StoryStats } from './home/StoryStats';
import { SelectionMosaic, TrendingRow, NewReleasesRow } from './home/SelectionMosaic';
import UpcomingRow from './announce/UpcomingRow';

/** Squelette de grille pendant le premier chargement (jamais un faux « vide »). */
function BookGridSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="animate-pulse">
          <div className="aspect-[2/3] w-full rounded-[12px] bg-[#EBE4FB] dark:bg-[#2A2140]" />
          <div className="mt-2 h-3 w-4/5 rounded bg-[#EBE4FB] dark:bg-[#2A2140]" />
          <div className="mt-1.5 h-2.5 w-1/2 rounded bg-[#F3EFF9] dark:bg-[#1E1814]" />
        </div>
      ))}
    </div>
  );
}

/**
 * Flux « Pour toi » garde entre deux visites (memoire + stockage local) : on
 * affiche toujours le dernier flux du serveur, meme ancien, pendant qu'on le
 * rafraichit. Sinon l'accueil montrait d'abord un calcul local (autre liste),
 * puis celle du serveur : des livres apparaissaient puis disparaissaient.
 */
const FEED_TTL_MS = 60_000;
const feedCache = new Map<string, { at: number; items: ScoredStory[] }>();
function feedStoreKey(key: string) { return `plume_feed_cache_${key}`; }
function readFeedEntry(key: string): { at: number; items: ScoredStory[] } | null {
  const hit = feedCache.get(key);
  if (hit) return hit;
  try {
    const raw = localStorage.getItem(feedStoreKey(key));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.items)) { feedCache.set(key, parsed); return parsed; }
  } catch { /* stockage indisponible */ }
  return null;
}
function writeFeedEntry(key: string, items: ScoredStory[]) {
  const entry = { at: Date.now(), items };
  feedCache.set(key, entry);
  try { localStorage.setItem(feedStoreKey(key), JSON.stringify(entry)); } catch { /* quota */ }
}

const GREETING_KEYS: Record<string, string> = { 'Bonjour': 'morning', 'Bon après-midi': 'afternoon', 'Bonsoir': 'evening' };
const ALL_GENRES = 'Tout'; // valeur interne du filtre (non affichée telle quelle)

interface HomeViewProps {
  currentUser: User;
  allUsers: User[];
  stories: Story[];
  /** Vrai tant qu'aucune liste de récits n'est connue (ni cache, ni serveur). */
  isLoading?: boolean;
  favorites: string[];
  readChapters: string[];
  lastReadProgress: { storyId: string; chapterId: string } | null;
  onSelectStory: (story: Story) => void;
  /** Ouvre la fiche de l'œuvre (synopsis + sommaire), même si la lecture est commencée. */
  onOpenStoryDetail?: (story: Story) => void;
  onToggleFavorite: (storyId: string) => void;
  onFollowAuthor: (authorId: string) => void;
  onOpenDiscussion: (partnerId: string) => void;
  onViewProfile?: (userId: string) => void;
  onOpenPersonalLibrary?: () => void;
  onOpenLibrary?: (query?: string) => void; // ouvre la Bibliothèque (ex-Explorer)
  onStartWriting?: () => void;               // ouvre l'écriture / création
}

export default function HomeView({
  currentUser,
  allUsers,
  stories,
  isLoading = false,
  favorites,
  readChapters,
  lastReadProgress,
  onSelectStory,
  onOpenStoryDetail,
  onToggleFavorite,
  onViewProfile,
  onOpenLibrary,
  onStartWriting,
  onOpenPersonalLibrary,
}: HomeViewProps) {
  const { t } = useTranslation('home');

  const [shareStory, setShareStory] = useState<Story | null>(null);
  const [copied, setCopied] = useState(false);
  const [searchText, setSearchText] = useState('');

  // Livres téléchargés (disponibles hors ligne). Se met à jour quand on
  // télécharge / retire un livre ailleurs dans l'app.
  // Téléchargement hors ligne depuis le menu « ⋯ » : les listes arrivent sans le
  // texte des chapitres, on le charge avant de stocker le livre complet.
  const handleToggleOffline = async (story: Story) => {
    if (isDownloaded(story.id)) { removeDownload(story.id); return; }
    try {
      let full = story;
      if (!hasStoryContent(story)) {
        const res = await fetch(`/api/stories/${encodeURIComponent(story.id)}/chapters`);
        if (!res.ok) throw new Error(String(res.status));
        full = applyChapterContent(story, await res.json());
      }
      showToast(downloadBook(full) ? t('resume.downloaded') : t('resume.downloadFailed'));
    } catch {
      showToast(t('resume.downloadFailed'));
    }
  };
  const [offlineBooks, setOfflineBooks] = useState<Story[]>(() => getDownloadedBooks());
  useEffect(() => {
    const refresh = () => setOfflineBooks(getDownloadedBooks());
    window.addEventListener('plume-offline-changed', refresh);
    return () => window.removeEventListener('plume-offline-changed', refresh);
  }, []);

  const discovery = useMemo(() => {
    try {
      const value = Number.parseFloat(localStorage.getItem(`plume_feed_discovery_${currentUser.id}`) || '');
      return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.5;
    } catch { return 0.5; }
  }, [currentUser.id]);

  // Repli d'image : une couverture morte (URL cassee) est remplacee par une
  // couverture generee localement (titre + degrade) au lieu d'une icone cassee.
  const onCoverError = (title: string) => (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.dataset.fallback) return; // pas de boucle si le repli echouait aussi
    img.dataset.fallback = '1';
    img.src = generateCoverDataUri(title || 'PLUME');
  };

  // Filter out published and safe stories
  const publishedStories = useMemo(() => stories.filter(s => s.status === 'Publié' && !s.isFlagged), [stories]);

  // Keep the card current when progress changes in this window or another tab.
  const [, refreshProgress] = useState(0);
  useEffect(() => {
    const refresh = () => refreshProgress(value => value + 1);
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === `plume_book_progress_${currentUser.id}`) refresh();
    };
    const onProgress = (event: Event) => {
      if ((event as CustomEvent).detail?.userId === currentUser.id) refresh();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('plume:book-progress', onProgress);
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('plume:book-progress', onProgress); };
  }, [currentUser.id]);

  // Resume from the actual saved position, not the number of chapters opened.
  // Progression UNIQUE (meme formule que la bibliotheque) : serveur en cache + local.
  let continueList: { story: Story; chapterIndex: number; percent: number }[] = [];
  const resumeInfo = (() => {
    const withProgress = publishedStories
      .filter(story => story.chapters.some(c => c.isPublished))
      .map(story => ({ story, progress: getStoryProgress(currentUser.id, story) }));
    const inProgress = withProgress
      .filter(item => item.progress.source !== 'none' && item.progress.percent < 100)
      .sort((a, b) => new Date(b.progress.updatedAt).getTime() - new Date(a.progress.updatedAt).getTime());
    continueList = inProgress.slice(0, 8).map(item => ({ story: item.story, chapterIndex: item.progress.chapterIndex, percent: item.progress.percent }));
    const recent = inProgress[0] ?? withProgress.find(item => item.story.id === lastReadProgress?.storyId && item.progress.percent < 100);
    if (!recent) return null;
    return { story: recent.story, chapterIndex: recent.progress.chapterIndex, percent: recent.progress.percent };
  })();

  // 2. "Pour toi" — diffusion personnalisée via l'algorithme de recommandation
  // (affinité de goût + signal social + qualité lissée + popularité à déclin
  // temporel + coup de pouce aux nouveautés + exploration). Cf. utils/recommendation.
  // Récits déjà lus (≥1 chapitre lu) ou en favori : on ne les re-pousse pas dans
  // « Pour toi », qui sert à faire découvrir de nouveaux récits.
  const excludeStoryIds = useMemo(() => {
    const readChapterSet = new Set(readChapters);
    const ids = new Set<string>(favorites);
    for (const story of stories) {
      if (story.chapters.some((ch) => readChapterSet.has(ch.id))) ids.add(story.id);
      // Même règle que le fil serveur : les récits aimés sont exclus aussi.
      if (story.likedBy?.includes(currentUser.id)) ids.add(story.id);
    }
    return Array.from(ids);
  }, [stories, favorites, readChapters, currentUser.id]);

  // Fil « Pour toi » calculé localement (instantané, fonctionne hors-ligne).
  const localForYou = useMemo(
    () => recommendStories(stories, currentUser, {
      // Selection recentree : uniquement ce qui touche tes gouts ; parmi eux,
      // les nouveautes gardent leur coup de pouce.
      weights: weightsForDiscovery(discovery),
      explorationRatio: explorationRatioForDiscovery(discovery),
      excludeStoryIds,
      tasteOnly: true,
      limit: 15,
      // Hasard stable (graine = compte + jour) : le fil local ne se remélange
      // pas à chaque mise à jour temps réel du catalogue.
      random: seededRandom(`${currentUser.id}:${new Date().toDateString()}`),
    }),
    [stories, currentUser, discovery, excludeStoryIds],
  );

  // Le serveur expose le MÊME algorithme sur tout le catalogue (incl. signaux
  // sociaux/collaboratifs complets) via /api/feed. On l'utilise s'il répond,
  // avec repli transparent sur le calcul local en cas d'échec/chargement.
  const feedKey = `${currentUser.id}:${discovery}:focus`;
  const [serverForYou, setServerForYou] = useState<ScoredStory[] | null>(() => readFeedEntry(feedKey)?.items ?? null);
  // Premier passage sans aucun flux connu : on attend la reponse du serveur
  // (quelques secondes au plus) au lieu d'afficher une liste locale differente.
  const [feedWaited, setFeedWaited] = useState(() => !!readFeedEntry(feedKey));
  useEffect(() => {
    let cancelled = false;
    const entry = readFeedEntry(feedKey);
    if (entry) { setServerForYou(entry.items); setFeedWaited(true); }
    // Flux recent : pas de nouvel appel.
    if (entry && Date.now() - entry.at < FEED_TTL_MS) return;
    const giveUp = window.setTimeout(() => { if (!cancelled) setFeedWaited(true); }, 3000);
    (async () => {
      try {
        const res = await fetch(`/api/feed?discovery=${discovery}&focus=1&limit=15`, { headers: authHeaders() });
        if (!res.ok) throw new Error(`feed ${res.status}`);
        const data = await res.json();
        if (!cancelled && Array.isArray(data.items)) {
          setServerForYou(data.items as ScoredStory[]);
          writeFeedEntry(feedKey, data.items as ScoredStory[]);
        }
      } catch {
        // Echec : on garde le dernier flux connu (ou le calcul local).
      } finally {
        if (!cancelled) setFeedWaited(true);
        window.clearTimeout(giveUp);
      }
    })();
    return () => { cancelled = true; window.clearTimeout(giveUp); };
  }, [discovery, currentUser.id]);

  // Les livres que tu viens de lire, aimer ou mettre en favori sortent tout de
  // suite de la selection, sans attendre le prochain flux du serveur.
  const displayForYou = useMemo(() => {
    if (!serverForYou) return feedWaited ? localForYou : [];
    const hidden = new Set(excludeStoryIds);
    // Version a jour du recit (compteurs, couverture) quand on l'a deja.
    const byId = new Map(stories.map(st => [st.id, st]));
    return serverForYou
      .filter(item => !hidden.has(item.story.id))
      .map(item => (byId.has(item.story.id) ? { ...item, story: { ...item.story, ...byId.get(item.story.id)! } } : item));
  }, [serverForYou, feedWaited, localForYou, excludeStoryIds, stories]);

  // 3. "Tendances" — activité RÉELLE des 7 derniers jours (calculée par le
  // serveur), même classement que l'Explorer.
  const trendingStories = useMemo(() => sortByTrend(publishedStories), [publishedStories]);

  // Texte d'accroche partagé avec le récit.
  const shareTextFor = (story: Story) => t('share.text', { title: story.title, author: story.authorName });

  // Copie le VRAI lien profond du récit (atteignable, ouvre le récit dans l'app).
  const handleCopyLink = (story: Story) => {
    navigator.clipboard.writeText(storyShareUrl(story.id))
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => { /* copie refusée : pas de faux « Copié » */ });
  };

  // Point d'entrée du partage : feuille système native si disponible (mobile/PWA),
  // sinon ouverture de la fenêtre de partage (liens d'intention réels + copie).
  const handleShareStory = async (story: Story) => {
    const ok = await shareStoryNative({
      title: story.title,
      text: shareTextFor(story),
      url: storyShareUrl(story.id),
    });
    if (!ok) setShareStory(story);
  };

  // Réseaux de partage : liens d'intention RÉELS (plus aucune simulation).
  // Chaque réseau porte son VRAI logo (SVG monochrome sur le rond de marque).
  const shareServices: { name: string; network: ShareNetwork; color: string; Icon: React.FC<{ className?: string }> }[] = [
    { name: 'WhatsApp', network: 'whatsapp', color: 'bg-[#25D366]', Icon: WhatsAppIcon },
    { name: 'Facebook', network: 'facebook', color: 'bg-[#1877F2]', Icon: FacebookIcon },
    { name: 'X / Twitter', network: 'twitter', color: 'bg-black', Icon: XTwitterIcon },
    { name: 'Telegram', network: 'telegram', color: 'bg-[#26A5E4]', Icon: TelegramIcon },
  ];

  const [greeting, setGreeting] = useState(() => localGreeting());
  const [genreFilter, setGenreFilter] = useState(ALL_GENRES);
  // Œuvre dont le menu « ⋯ » est ouvert (une par carte de « Continuer la lecture »).
  const [resumeMenu, setResumeMenuState] = useState<{ story: Story; anchor: HTMLElement } | null>(null);
  const closeResumeMenu = useCallback(() => setResumeMenuState(null), []);
  const toggleResumeMenu = (story: Story, anchor: HTMLElement) =>
    setResumeMenuState(prev => (prev?.story.id === story.id ? null : { story, anchor }));
  const menuItem = 'block w-full rounded-lg p-2 text-start min-h-[44px] hover:bg-[#F5F2FD] focus:bg-[#F5F2FD] focus:outline-none dark:hover:bg-[#2A2140] dark:focus:bg-[#2A2140]';
  const runMenuAction = (action: (story: Story) => void) => () => {
    if (!resumeMenu) return;
    const { story } = resumeMenu;
    closeResumeMenu();
    action(story);
  };
  useEffect(() => {
    const refresh = () => setGreeting(localGreeting());
    const timer = window.setInterval(refresh, 15_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  const featuredStory = publishedStories.find(s => s.featured) || trendingStories[0];
  const genres = [ALL_GENRES, ...Array.from(new Set(publishedStories.flatMap(s => s.genres?.length ? s.genres : [s.genre]).filter(Boolean))).slice(0, 6)];
  // Selection en attente du premier flux : squelette plutot qu'une liste provisoire.
  const forYouPending = !serverForYou && !feedWaited && genreFilter === ALL_GENRES;
  const recommended = displayForYou.map(item => item.story).filter(s => s.status === 'Publié' && !s.isFlagged);
  const candidates = recommended.length ? recommended : trendingStories;
  const rankedCatalog = [...candidates, ...trendingStories.filter(story => !candidates.some(candidate => candidate.id === story.id))];
  const forYou = genreFilter === ALL_GENRES ? candidates : rankedCatalog.filter(s => [s.genre, ...(s.genres || [])].includes(genreFilter));
  // Jusqu'a 15 recits (3 panneaux) qui touchent tes gouts, sans remplissage
  // par les tendances. Compte sans aucun gout connu : repli sur les tendances.
  const visibleBooks = (genreFilter === ALL_GENRES ? candidates : forYou).slice(0, 15);
  // « Dernieres sorties » : nouveaux recits et nouveaux chapitres, du plus recent.
  // Les recits de l'auteur y figurent aussi : il doit voir sa propre sortie
  // (isEligible les exclut, ce qui reste voulu pour les recommandations).
  const latestReleases = useMemo(() => publishedStories
    .filter(s => s.authorId === currentUser.id || isEligible(currentUser, s))
    .map(s => ({ s, at: latestReleaseTime(s) }))
    .sort((a, b) => b.at - a.at)
    .slice(0, 10)
    .map(x => x.s), [publishedStories, currentUser]);
  const trendingRow = trendingStories.slice(0, 10);
  const cover = (story: Story, width = 360) => optimizedImage(story.cover, width) || generateCoverDataUri(story.title);

  const genresOf = (story: Story) => (story.genres?.length ? story.genres : [story.genre]).filter(Boolean).slice(0, 3).map(labelGenre).join(' – ');
  const sectionHead = (title: string, onAll?: () => void, allLabel?: string) => (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="font-serif text-[20px] font-semibold tracking-[-0.01em] text-[#7C3AED] dark:text-[#B9A2F1] sm:text-2xl">{title}</h2>
      {onAll && <button onClick={onAll} aria-label={allLabel ?? t('section.seeAllOf', { title })} className="-me-2 flex min-h-[44px] items-center px-2 text-[12px] text-[#9A8F86] hover:text-[#7C3AED]">{t('section.seeAll')}</button>}
    </div>
  );
  return (
    <div className="home-redesign mx-auto w-full max-w-6xl px-[18px] pt-2 pb-8 text-[#241A14] dark:text-[#F1E8DA] sm:px-7 lg:px-10 lg:pt-7 text-start">
      <header className="mb-5">
        {(() => {
          // Salutation en noir (jour) / blanc (nuit) ; seul le prénom reste violet.
          const firstName = currentUser.username.replace(/^@/, '').split(' ')[0];
          const full = t(`greeting.${GREETING_KEYS[greeting.message] ?? 'evening'}`, { name: firstName });
          const at = firstName ? full.indexOf(firstName) : -1;
          return (
            <p className="plume-hand -rotate-2 origin-left rtl:origin-right text-[24px] leading-none text-[#241A14] dark:text-white flex min-w-0 whitespace-nowrap">
              {at < 0 ? full : (<>
                <span className="shrink-0 whitespace-pre">{full.slice(0, at)}</span>
                <span className="min-w-0 overflow-hidden text-ellipsis text-[#7C3AED] dark:text-[#B9A2F1]">{firstName}</span>
                <span className="shrink-0 whitespace-pre">{full.slice(at + firstName.length)}</span>
              </>)}
            </p>
          );
        })()}
        <h1 className="mt-0.5 font-serif text-[24px] font-semibold leading-tight tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1] sm:text-[30px]">{t('header.title')}</h1>
        <form role="search" onSubmit={e => { e.preventDefault(); if (searchText.trim()) onOpenLibrary?.(searchText.trim()); }} className="relative mt-3">
          <Search className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#7C3AED] dark:text-[#B9A2F1]" />
          <input type="search" aria-label={t('search.aria')} value={searchText} onChange={e => setSearchText(e.target.value)} placeholder={t('search.placeholder')} className="h-12 w-full rounded-full border-0 bg-[#F3EFF9] ps-12 pe-4 text-[14px] text-[#241A14] placeholder:text-[#9A8F86] outline-none focus:ring-2 focus:ring-[#7C3AED]/40 dark:bg-[#1E1814] dark:text-[#F1E8DA] dark:placeholder:text-[#9A8F86]" />
        </form>
      </header>
      {/* RÉSULTATS DE RECHERCHE (livres + comptes) — remplacent le fil tant
          qu'une requête est saisie. */}
      {(() => {
        const q = searchText.trim().toLowerCase();
        if (!q) return null;
        const bookResults = publishedStories.filter((s) =>
          s.title.toLowerCase().includes(q) ||
          (s.authorName || '').toLowerCase().includes(q) ||
          (s.genre || '').toLowerCase().includes(q) ||
          (s.category || '').toLowerCase().includes(q) ||
          (s.tags || []).some((t) => String(t).toLowerCase().includes(q))
        ).slice(0, 30);
        const userResults = allUsers.filter((u) =>
          u && u.id !== currentUser.id &&
          ((u.username || '').toLowerCase().includes(q) || (u.bio || '').toLowerCase().includes(q))
        ).slice(0, 30);

        return (
          <div className="space-y-5 animate-fade-in">
            {/* Livres */}
            {bookResults.length > 0 && (
              <section className="space-y-2">
                <h3 className="font-extrabold text-[11px] uppercase tracking-widest text-[#6A2FCF] dark:text-[#B9A2F1] flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" /> {t('search.books', { count: bookResults.length })}
                </h3>
                <div className="space-y-1.5">
                  {bookResults.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => onSelectStory(s)}
                      className="w-full flex items-center gap-3 min-h-[56px] p-2.5 rounded-2xl bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] hover:border-[#B9A2F1] dark:hover:border-[#8656E6] transition text-start"
                    >
                      <img src={optimizedImage(s.cover, 120)} alt={s.title} className="w-10 h-14 rounded-lg object-cover shrink-0 bg-[#EBE4FB] dark:bg-[#1E1814]" referrerPolicy="no-referrer" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-serif font-black text-[#241A14] dark:text-[#F1E8DA] truncate">{s.title}</p>
                        <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] truncate">{t('search.byAuthorGenre', { author: s.authorName, genre: labelGenre(s.genre) })}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Comptes */}
            {userResults.length > 0 && (
              <section className="space-y-2">
                <h3 className="font-extrabold text-[11px] uppercase tracking-widest text-[#6A2FCF] dark:text-[#B9A2F1] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" /> {t('search.accounts', { count: userResults.length })}
                </h3>
                <div className="space-y-1.5">
                  {userResults.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => onViewProfile?.(u.id)}
                      className="w-full flex items-center gap-3 min-h-[56px] p-2.5 rounded-2xl bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] hover:border-[#B9A2F1] dark:hover:border-[#8656E6] transition text-start"
                    >
                      {u.avatar ? (
                        <UserFrame userId={u.id}>
                          <img
                          src={optimizedImage(u.avatar, 64, { square: true })}
                          alt={u.username}
                          className="w-10 h-10 rounded-full object-cover shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        </UserFrame>
                      ) : (
                        <span aria-hidden="true" className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center bg-[#EBE4FB] text-[#5626A8] dark:bg-[#5626A8]/40 dark:text-[#D7C9F7] font-bold">
                          {(u.username || '?').charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-black text-[#241A14] dark:text-[#F1E8DA] truncate flex items-center gap-1">
                          {u.username}
                          {u.isVerified && <VerifiedBadge size="sm" />}
                        </p>
                        <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] truncate">{u.bio || t('search.communityMember')}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {bookResults.length === 0 && userResults.length === 0 && (
              <p className="text-center text-sm text-[#6B5A48] dark:text-[#B8A992] py-12">{t('search.noResults', { query: searchText.trim() })}</p>
            )}
          </div>
        );
      })()}


      {!searchText.trim() && <div className="space-y-7 sm:space-y-9">
        {resumeInfo && <section id="resume-reading-card" aria-label={t('resume.title')}>
          {sectionHead(t('resume.title'), onOpenPersonalLibrary, t('resume.seeLibrary'))}
          <div className="-mx-[18px] flex snap-x snap-mandatory gap-3 overflow-x-auto px-[18px] pb-2 scrollbar-none sm:-mx-7 sm:px-7 lg:mx-0 lg:px-0">
            {(continueList.length ? continueList : [resumeInfo]).map(item => <article key={item.story.id} className="relative flex w-[86%] max-w-[420px] shrink-0 snap-start gap-3.5 rounded-[20px] bg-[#F3EFF9] p-3 dark:bg-[#1E1814]">
              <button onClick={() => onSelectStory(item.story)} aria-label={t('resume.resumeBook', { title: item.story.title })} className="relative h-[150px] w-[100px] shrink-0 overflow-hidden rounded-[12px] shadow-[0_4px_14px_rgba(36,26,20,.14)]">
                <img src={cover(item.story, 220)} alt={item.story.title} onError={onCoverError(item.story.title)} className="h-full w-full object-cover" />
                <span className="absolute inset-x-1.5 bottom-1.5 flex h-5 items-center overflow-hidden rounded-full bg-black/45 backdrop-blur-sm">
                  <span role="progressbar" aria-label={t('resume.progress')} aria-valuenow={Math.round(item.percent)} aria-valuemin={0} aria-valuemax={100} className="absolute inset-y-0 start-0 rounded-full bg-[#9B78EA]" style={{ width: `${item.percent}%` }} />
                  <span className="relative w-full text-center text-[11px] font-bold text-white">{formatNumber(Math.round(item.percent) / 100, { style: 'percent' })}</span>
                </span>
              </button>
              <div className="flex min-w-0 flex-1 flex-col py-0.5">
                <button onClick={() => onSelectStory(item.story)} className="pe-7 text-start"><h3 className="line-clamp-2 font-serif text-[16px] font-semibold leading-snug text-[#241A14] dark:text-[#F1E8DA]">{item.story.title}</h3></button>
                <p className="mt-0.5 truncate text-[11px] text-[#9A8F86]">{t('resume.authorChapter', { author: item.story.authorName, chapter: item.chapterIndex + 1 })}</p>
                <p className="truncate text-[11px] text-[#9A8F86]">{genresOf(item.story)}</p>
                {item.story.description && <p className="mt-1.5 line-clamp-3 font-serif text-[12px] italic leading-snug text-[#6B5A48] dark:text-[#B8A992]">{item.story.description}</p>}
                <div className="mt-auto flex items-center justify-between pt-1.5 text-[12px] text-[#6B5A48] dark:text-[#B8A992]">
                  <StoryStats story={item.story} className="font-bold text-[#241A14] dark:text-[#F1E8DA]" />
                </div>
              </div>
              <button aria-label={t('resume.options')} aria-haspopup="menu" aria-expanded={resumeMenu?.story.id === item.story.id} onClick={(e) => toggleResumeMenu(item.story, e.currentTarget)} className="absolute end-0.5 top-0.5 flex h-11 w-11 items-center justify-center text-[#9A8F86]"><MoreHorizontal className="h-5 w-5" /></button>
            </article>)}
          </div>
          {resumeMenu && <AnchoredMenu anchor={resumeMenu.anchor} label={t('resume.options')} onClose={closeResumeMenu}>
            {onOpenStoryDetail && <button role="menuitem" className={menuItem} onClick={runMenuAction(onOpenStoryDetail)}>{t('resume.viewDetails')}</button>}
            <button role="menuitem" className={menuItem} onClick={runMenuAction(story => onToggleFavorite(story.id))}>{favorites.includes(resumeMenu.story.id) ? t('resume.removeFavorite') : t('resume.addFavorite')}</button>
            <button role="menuitem" className={menuItem} onClick={runMenuAction(story => { void handleShareStory(story); })}>{t('resume.share')}</button>
            <button role="menuitem" className={menuItem} onClick={runMenuAction(story => { void handleToggleOffline(story); })}>{offlineBooks.some((b) => b.id === resumeMenu.story.id) ? t('resume.removeDownload') : t('resume.download')}</button>
          </AnchoredMenu>}
        </section>}

        {latestReleases.length > 0 && <section aria-label={t('latest.title')}>
          {sectionHead(t('latest.title'), () => onOpenLibrary?.())}
          <NewReleasesRow books={latestReleases} cover={cover} onSelect={onSelectStory} onCoverError={onCoverError} />
        </section>}

        {/* Bientot : chapitres annonces de la bibliotheque et des auteurs suivis. */}
        <UpcomingRow stories={stories} cover={cover} onSelect={onOpenStoryDetail ?? onSelectStory} title={(label) => sectionHead(label)} currentUserId={currentUser.id} />

        <section aria-label={t('forYou.title')}>
          {sectionHead(t('forYou.title'), () => onOpenLibrary?.())}
          {/* Filtres par genre retires de l'accueil (demande produit). */}
          {forYouPending ? <BookGridSkeleton label={t('forYou.loading')} /> : visibleBooks.length ? <SelectionMosaic books={visibleBooks} cover={cover} onSelect={onSelectStory} onCoverError={onCoverError} /> : isLoading ? <BookGridSkeleton label={t('forYou.loading')} /> : <div className="rounded-[20px] bg-[#F3EFF9] p-6 text-center text-[14px] text-[#6B5A48] dark:bg-[#1E1814] dark:text-[#B8A992] space-y-4">
            <p>{publishedStories.length ? t('forYou.emptyGenre') : t('forYou.emptyAll')}</p>
            {/* Premier pas : ne jamais laisser un nouveau compte devant une page vide. */}
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => onOpenLibrary?.()} className="min-h-[44px] px-5 rounded-full bg-[#7C3AED] text-white font-bold">{t('forYou.emptyExplore')}</button>
              {onStartWriting && <button type="button" onClick={onStartWriting} className="min-h-[44px] px-5 rounded-full border border-[#7C3AED] text-[#5626A8] dark:text-[#D7C9F7] font-bold">{t('forYou.emptyWrite')}</button>}
            </div>
          </div>}
        </section>

        {featuredStory && trendingStories.length > 0 && <section aria-label={t('trending.title')}>
          {sectionHead(t('trending.title'), () => onOpenLibrary?.())}
          <TrendingRow books={trendingRow} cover={cover} onSelect={onSelectStory} onCoverError={onCoverError} />
        </section>}
      {/* SECTION: LIVRES TÉLÉCHARGÉS (disponibles hors ligne) */}
      {offlineBooks.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 font-serif text-[20px] font-semibold tracking-[-0.01em] text-[#7C3AED] dark:text-[#B9A2F1] sm:text-2xl">
            <Download className="h-5 w-5 text-[#7C3AED] dark:text-[#B9A2F1]" />
            <span>{t('offline.title')} <span className="text-[14px] font-normal text-[#9A8F86]">({offlineBooks.length})</span></span>
          </h2>
          <div className="flex space-x-3 overflow-x-auto pb-2 scrollbar-none lg:grid lg:grid-cols-5 lg:gap-4 lg:space-x-0 lg:overflow-visible">
            {offlineBooks.map((book) => (
              <div key={book.id} className="w-32 flex-shrink-0 lg:w-auto relative">
                <div
                  onClick={() => onSelectStory(book)}
                  className="aspect-[2/3] w-full rounded-[12px] overflow-hidden cursor-pointer bg-[#EBE4FB] dark:bg-[#1E1814] shadow-[0_4px_14px_rgba(36,26,20,.12)] relative group"
                >
                  {book.cover && (
                    <img src={optimizedImage(book.cover, 220)} alt={book.title} onError={onCoverError(book.title)} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  )}
                  <span className="absolute top-1.5 start-1.5 text-[11px] bg-[#EBE4FB] text-[#5626A8] rounded-full font-extrabold px-1.5 py-0.5 rounded">{t('offline.badge')}</span>
                  <button
                    onClick={async (e) => { e.stopPropagation(); if (await confirmDelete(t('common:confirmDelete.download'))) removeDownload(book.id); }}
                    className="absolute top-0 end-0 h-11 w-11 flex items-center justify-center"
                    aria-label={t('offline.remove')}
                    title={t('offline.remove')}
                  >
                    <span className="p-1.5 rounded-full bg-[#F5F2FD] border border-[#ECE7F3] text-[#241A14] hover:bg-[#EBE4FB] transition"><Trash2 className="w-3 h-3" /></span>
                  </button>
                </div>
                <h4 onClick={() => onSelectStory(book)} className="mt-1.5 font-serif text-[13px] font-bold line-clamp-1 cursor-pointer hover:text-[#7C3AED]">{book.title}</h4>
                <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] line-clamp-1">{book.authorName}</p>
                <StoryStats story={stories.find((st) => st.id === book.id) || book} className="mt-0.5 text-[11px] font-semibold text-[#6B5A48] dark:text-[#B8A992]" />
              </div>
            ))}
          </div>
        </section>
      )}

      </div>}
      {shareStory && (
        <div className="fixed inset-0 z-50 flex items-end justify-center animate-fade-in select-none">
          <div 
            className="absolute inset-0 bg-[#241A14]/50" 
            onClick={() => setShareStory(null)} 
          />

          <div role="dialog" aria-modal="true" aria-label={t('share.title')} className="relative w-full max-w-xl bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] rounded-t-[28px] border-t-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_-4px_24px_rgba(124,58,237,0.12)] animate-slide-up flex flex-col px-5 pt-3 space-y-5" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
            
            {/* Top little handle grip indicator */}
            <div className="w-10 h-1 bg-[#D7C9F7] dark:bg-[#3A2F27] rounded-full mx-auto" />

            <div className="flex justify-between items-center gap-3 border-b-[1.5px] border-dashed border-[#D7C9F7] dark:border-[#3A2F27] pb-3">
              <div className="text-start min-w-0">
                <span className="text-[11px] tracking-wider uppercase font-bold text-[#6A2FCF] dark:text-[#B9A2F1] block">{t('share.title')}</span>
                <p className="font-serif font-black text-[18px] leading-tight line-clamp-1">{shareStory.title}</p>
              </div>
              <button 
                id="close-home-share-modal"
                onClick={() => setShareStory(null)}
                aria-label={t('common:close')}
                className="h-11 w-11 shrink-0 flex items-center justify-center rounded-full border-[1.5px] border-[#ECE7F3] bg-[#F5F2FD] text-[#241A14] hover:bg-[#EBE4FB] dark:border-[#3A2F27] dark:bg-[#14100D] dark:text-[#F1E8DA]"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Réseaux de partage : liens d'intention réels */}
            <div className="grid grid-cols-4 gap-2 pt-1.5 select-none text-center">
              {shareServices.map((srv) => (
                <button
                  key={srv.name}
                  id={`share-srv-${srv.name.toLowerCase().replace(/\s+/g, '-')}`}
                  onClick={() => {
                    openShareIntent(srv.network, { url: storyShareUrl(shareStory.id), text: shareTextFor(shareStory) });
                    setShareStory(null);
                  }}
                  className="flex flex-col items-center justify-center space-y-1.5 min-h-[44px] cursor-pointer"
                >
                  <div className={`w-11 h-11 rounded-full ${srv.color} text-white flex items-center justify-center shadow-sm hover:opacity-90 transition`}>
                    <srv.Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] text-[#5C4F44] dark:text-[#B8A992] font-bold">{srv.name.split(' ')[0]}</span>
                </button>
              ))}
            </div>

            {/* Copie manuelle du lien réel */}
            <div className="pt-3 border-t-[1.5px] border-dashed border-[#D7C9F7] dark:border-[#3A2F27] flex items-center gap-2">
              <div className="flex-1 min-w-0 bg-white dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] p-2.5 rounded-xl text-[12px] text-[#5C4F44] dark:text-[#B8A992] font-mono truncate select-all" dir="ltr">
                {storyShareUrl(shareStory.id)}
              </div>
              <button
                id="home-copy-link-btn"
                onClick={() => handleCopyLink(shareStory)}
                className="min-h-[44px] px-4 bg-[#7C3AED] hover:bg-[#6A2FCF] text-white rounded-full text-[13px] font-bold flex items-center gap-1.5 shrink-0 transition duration-200"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? t('share.copied') : t('share.copy')}</span>
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { BookOpen, Download, Trash2, Heart, Star, Clock, Users, Eye, Compass, Copy, Search, X as CloseIcon, Check, ChevronRight, MoreHorizontal } from 'lucide-react';
import { User, Story } from '../types';
import { getDownloadedBooks, removeDownload } from '../utils/offline';
import { optimizedImage } from '../utils/imageUrl';
import { VerifiedBadge } from './VerifiedBadge';
import { recommendStories, hotScore, weightsForDiscovery, explorationRatioForDiscovery, ScoredStory } from '../utils/recommendation';
import { authHeaders } from '../utils/auth';
import { storyShareUrl, shareStoryNative, openShareIntent, ShareNetwork } from '../utils/share';
import { WhatsAppIcon, FacebookIcon, XTwitterIcon, TelegramIcon } from './BrandIcons';
import { localGreeting } from '../utils/greeting';
import { getStoryProgress } from '../utils/readingProgress';
import { generateCoverDataUri } from '../utils/coverImage';

/** Formate un compteur de façon compacte : 1234 → « 1,2 k », 1500000 → « 1,5 M ». */
function formatStat(n: number): string {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')} M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace('.', ',').replace(',0', '')} k`;
  return String(v);
}

interface HomeViewProps {
  currentUser: User;
  allUsers: User[];
  stories: Story[];
  favorites: string[];
  readChapters: string[];
  lastReadProgress: { storyId: string; chapterId: string } | null;
  onSelectStory: (story: Story) => void;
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
  favorites,
  readChapters,
  lastReadProgress,
  onSelectStory,
  onToggleFavorite,
  onViewProfile,
  onOpenLibrary,
  onOpenPersonalLibrary,
}: HomeViewProps) {

  const [shareStory, setShareStory] = useState<Story | null>(null);
  const [copied, setCopied] = useState(false);
  const [searchText, setSearchText] = useState('');

  // Livres téléchargés (disponibles hors ligne). Se met à jour quand on
  // télécharge / retire un livre ailleurs dans l'app.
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
  const publishedStories = stories.filter(s => s.status === 'Publié' && !s.isFlagged);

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
  const resumeInfo = (() => {
    const withProgress = publishedStories
      .filter(story => story.chapters.some(c => c.isPublished))
      .map(story => ({ story, progress: getStoryProgress(currentUser.id, story) }));
    const inProgress = withProgress
      .filter(item => item.progress.source !== 'none' && item.progress.percent < 100)
      .sort((a, b) => new Date(b.progress.updatedAt).getTime() - new Date(a.progress.updatedAt).getTime());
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
    }
    return Array.from(ids);
  }, [stories, favorites, readChapters]);

  // Fil « Pour toi » calculé localement (instantané, fonctionne hors-ligne).
  const localForYou = useMemo(
    () => recommendStories(stories, currentUser, {
      weights: weightsForDiscovery(discovery),
      explorationRatio: explorationRatioForDiscovery(discovery),
      excludeStoryIds,
      limit: 12,
    }),
    [stories, currentUser, discovery, excludeStoryIds],
  );

  // Le serveur expose le MÊME algorithme sur tout le catalogue (incl. signaux
  // sociaux/collaboratifs complets) via /api/feed. On l'utilise s'il répond,
  // avec repli transparent sur le calcul local en cas d'échec/chargement.
  const [serverForYou, setServerForYou] = useState<ScoredStory[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/feed?discovery=${discovery}&limit=12`, { headers: authHeaders() });
        if (!res.ok) throw new Error(`feed ${res.status}`);
        const data = await res.json();
        if (!cancelled && Array.isArray(data.items)) {
          setServerForYou(data.items as ScoredStory[]);
        }
      } catch {
        if (!cancelled) setServerForYou(null); // repli sur le local
      }
    })();
    return () => { cancelled = true; };
  }, [discovery, currentUser.id]);

  const displayForYou = serverForYou ?? localForYou;

  // 3. "Tendances populaires" — popularité AVEC déclin temporel (style HN/Reddit)
  // pour faire tourner le contenu au lieu de figer les vieux hits en tête.
  const trendingStories = useMemo(() => {
    const now = Date.now();
    return publishedStories.slice().sort((a, b) => hotScore(b, now, 1.5) - hotScore(a, now, 1.5));
  }, [publishedStories]);

  // Texte d'accroche partagé avec le récit.
  const shareTextFor = (story: Story) => `« ${story.title} » de ${story.authorName} sur PLUME`;

  // Copie le VRAI lien profond du récit (atteignable, ouvre le récit dans l'app).
  const handleCopyLink = (story: Story) => {
    navigator.clipboard.writeText(storyShareUrl(story.id)).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
  const [genreFilter, setGenreFilter] = useState('Tout');
  const [resumeMenu, setResumeMenu] = useState(false);
  useEffect(() => {
    const refresh = () => setGreeting(localGreeting());
    const timer = window.setInterval(refresh, 15_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  const featuredStory = publishedStories.find(s => s.featured) || trendingStories[0];
  const genres = ['Tout', ...Array.from(new Set(publishedStories.flatMap(s => s.genres?.length ? s.genres : [s.genre]).filter(Boolean))).slice(0, 6)];
  const recommended = displayForYou.map(item => item.story).filter(s => s.status === 'Publié' && !s.isFlagged);
  const candidates = recommended.length ? recommended : trendingStories;
  const rankedCatalog = [...candidates, ...trendingStories.filter(story => !candidates.some(candidate => candidate.id === story.id))];
  const forYou = genreFilter === 'Tout' ? candidates : rankedCatalog.filter(s => [s.genre, ...(s.genres || [])].includes(genreFilter));
  const visibleBooks = forYou.slice(0, 9);
  const cover = (story: Story, width = 360) => optimizedImage(story.cover, width) || generateCoverDataUri(story.title);

  return (
    <div className="home-redesign mx-auto w-full max-w-6xl px-[18px] pt-2 pb-8 text-left text-[#241A14] dark:text-[#F1E8DA] sm:px-7 lg:px-10 lg:pt-7">
      <header className="mb-4">
        <p className="plume-hand -rotate-2 origin-left text-[24px] leading-none text-[#9B78EA]">{greeting.message.toLowerCase()} {currentUser.username.replace(/^@/, '').split(' ')[0]},</p>
        <h1 className="mt-1 font-serif text-[clamp(30px,8.4vw,44px)] font-bold leading-[0.98] tracking-[-0.035em]">
          Lis. Écris. <span className="italic font-medium text-[#7C3AED] dark:text-[#B9A2F1]">Raconte-toi.</span>
        </h1>
        <form role="search" onSubmit={e => { e.preventDefault(); if (searchText.trim()) onOpenLibrary?.(searchText.trim()); }} className="relative mt-3">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-5 w-5 text-[#6B5A48] dark:text-[#B8A992]" />
          <input type="search" aria-label="Rechercher un livre ou un auteur" value={searchText} onChange={e => setSearchText(e.target.value)} placeholder="Un livre, un auteur, un univers…" className="h-12 w-full rounded-[16px] border-[1.5px] border-[#ECE7F3] bg-[#F5F2FD] dark:bg-[#1E1814] dark:border-[#3A2F27] pl-11 pr-4 text-[14px] placeholder:text-[#6B5A48] dark:placeholder:text-[#B8A992] outline-none shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none focus:ring-2 focus:ring-[#7C3AED]/50" />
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
                  <BookOpen className="w-3.5 h-3.5" /> Livres ({bookResults.length})
                </h3>
                <div className="space-y-1.5">
                  {bookResults.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => onSelectStory(s)}
                      className="w-full flex items-center gap-3 min-h-[56px] p-2.5 rounded-2xl bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] hover:border-[#B9A2F1] dark:hover:border-[#8656E6] transition text-left"
                    >
                      <img src={optimizedImage(s.cover, 120)} alt={s.title} className="w-10 h-14 rounded-lg object-cover shrink-0 bg-[#EBE4FB] dark:bg-[#1E1814]" referrerPolicy="no-referrer" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-serif font-black text-[#241A14] dark:text-[#F1E8DA] truncate">{s.title}</p>
                        <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] truncate">Par {s.authorName} · {s.genre}</p>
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
                  <Users className="w-3.5 h-3.5" /> Comptes ({userResults.length})
                </h3>
                <div className="space-y-1.5">
                  {userResults.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => onViewProfile?.(u.id)}
                      className="w-full flex items-center gap-3 min-h-[56px] p-2.5 rounded-2xl bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] hover:border-[#B9A2F1] dark:hover:border-[#8656E6] transition text-left"
                    >
                      {u.avatar ? (
                        <img
                          src={optimizedImage(u.avatar, 64, { square: true })}
                          alt={u.username}
                          className="w-10 h-10 rounded-full object-cover shrink-0"
                          referrerPolicy="no-referrer"
                        />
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
                        <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] truncate">{u.bio || 'Membre de la communauté'}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {bookResults.length === 0 && userResults.length === 0 && (
              <p className="text-center text-sm text-[#6B5A48] dark:text-[#B8A992] py-12">Aucun résultat pour « {searchText.trim()} ».</p>
            )}
          </div>
        );
      })()}


      {!searchText.trim() && <div className="space-y-4 sm:space-y-7">
        {resumeInfo && <section id="resume-reading-card" aria-label="Reprendre ma lecture">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-serif text-[20px] font-bold sm:text-2xl">Reprendre ma lecture</h2>
            <button aria-label="Voir ma bibliothèque" onClick={onOpenPersonalLibrary} className="h-11 w-11 -mr-2 flex items-center justify-center"><ChevronRight className="h-5 w-5 text-[#6B5A48] dark:text-[#B8A992]" /></button>
          </div>
          <div className="relative flex items-center gap-3 rounded-[22px] bg-[#7C3AED] text-[#FAF8FD] border-[1.5px] border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] p-3.5 sm:gap-5 sm:p-4">
            <button onClick={() => onSelectStory(resumeInfo.story)} aria-label={`Reprendre ${resumeInfo.story.title}`} className="shrink-0">
              <img src={cover(resumeInfo.story, 180)} alt={resumeInfo.story.title} onError={onCoverError(resumeInfo.story.title)} className="h-[96px] w-[66px] -rotate-3 rounded-md object-cover shadow-[0_2px_12px_rgba(124,58,237,0.08)] sm:h-28 sm:w-20" />
            </button>
            <div className="min-w-0 flex-1 self-center">
              <h3 className="line-clamp-2 pr-5 font-serif text-base font-bold leading-tight sm:text-xl">{resumeInfo.story.title}</h3>
              <p className="mt-1 truncate text-xs text-[#EBE4FB]">{resumeInfo.story.authorName}</p>
              <p className="mt-2 text-[11px] sm:text-xs">Chapitre {resumeInfo.chapterIndex + 1} <span className="px-1">·</span> {Math.round(resumeInfo.percent)} %</p>
              <div role="progressbar" aria-label="Progression de lecture" aria-valuenow={Math.round(resumeInfo.percent)} aria-valuemin={0} aria-valuemax={100} className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#5626A8]">
                <div className="h-full rounded-full bg-[#EBE4FB]" style={{ width: `${resumeInfo.percent}%` }} />
              </div>
              <button onClick={() => onSelectStory(resumeInfo.story)} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#9B78EA] border-[1.5px] border-[#ECE7F3] px-4 py-2 text-[13px] font-extrabold text-[#241A14] hover:brightness-105"><BookOpen className="h-4 w-4" />Reprendre</button>
            </div>

            <button aria-label="Options de la lecture" aria-expanded={resumeMenu} onClick={() => setResumeMenu(!resumeMenu)} className="absolute right-3 top-2 p-1 text-[#EBE4FB]"><MoreHorizontal className="h-5 w-5" /></button>
            {resumeMenu && <><button aria-label="Fermer les options" className="fixed inset-0 z-10 cursor-default" onClick={() => setResumeMenu(false)} /><div className="absolute right-3 top-10 z-20 rounded-xl border-[1.5px] border-[#ECE7F3] bg-white p-1.5 text-[13px] shadow-xl dark:border-[#3A2F27] dark:bg-[#1E1814]">
              <button className="block w-full rounded-lg p-2 text-left min-h-[44px] hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814]" onClick={() => { onToggleFavorite(resumeInfo.story.id); setResumeMenu(false); }}>{favorites.includes(resumeInfo.story.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}</button>
              <button className="block w-full rounded-lg p-2 text-left min-h-[44px] hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814]" onClick={() => { void handleShareStory(resumeInfo.story); setResumeMenu(false); }}>Partager ce récit</button>
            </div></>}
          </div>
        </section>}

        {featuredStory && <section aria-label="À la une">
          <div className="mb-2 flex items-end gap-2">
            <h2 className="font-serif text-[20px] font-bold tracking-[-0.02em] sm:text-2xl">À la une</h2>
            <span className="plume-hand -rotate-2 pb-0.5 text-[19px] leading-none text-[#9B78EA]">choisi pour toi</span>
          </div>
          <div className="relative isolate flex min-h-[186px] overflow-hidden rounded-[22px] border-[1.5px] border-[#ECE7F3] bg-[#EBE4FB] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:border-[#3A2F27] dark:bg-[#1E1814] dark:shadow-none sm:min-h-[260px] lg:min-h-[300px]">
            <div className="absolute -right-10 -top-10 -z-10 h-44 w-44 rounded-full bg-[#9B78EA] opacity-90 dark:opacity-30 sm:h-64 sm:w-64" aria-hidden="true" />
            <div className="relative z-10 flex w-[60%] flex-col items-start justify-center px-4 py-5 sm:px-7 sm:py-8 lg:px-10">
              <span className="mb-2 rotate-[-4deg] rounded-md border-[1.5px] border-[#ECE7F3] bg-[#F5F2FD] px-2 py-0.5 text-[11px] font-extrabold text-[#241A14] sm:text-xs">Votre prochaine obsession</span>
              <h3 className="line-clamp-3 font-serif text-[clamp(24px,6vw,46px)] font-bold leading-[1.02] tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">{featuredStory.title}</h3>
              <p className="mt-2 line-clamp-1 text-[12px] font-medium text-[#6B5A48] dark:text-[#B8A992] sm:text-sm">{[featuredStory.genre, ...(featuredStory.tags || []).slice(0, 1)].filter(Boolean).join(' · ')}</p>
              <button onClick={() => onSelectStory(featuredStory)} className="mt-4 flex min-h-[44px] items-center gap-1.5 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#7C3AED] px-5 text-[13px] font-extrabold text-[#FAF8FD] transition hover:bg-[#6A2FCF] sm:mt-6 sm:text-sm">Découvrir <ChevronRight className="h-4 w-4" /></button>
            </div>
            <div className="pointer-events-none absolute bottom-[10%] right-[6%] top-[10%] w-[30%]">
              <img src={cover(featuredStory, 500)} alt={`Couverture de ${featuredStory.title}`} onError={onCoverError(featuredStory.title)} className="h-full w-full rotate-[4deg] rounded-[8px] border-[1.5px] border-[#ECE7F3] object-cover shadow-[4px_5px_0_rgba(36,26,20,.35)]" />
            </div>
          </div>
        </section>}

        <section aria-label="Pour vous">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-serif text-[20px] font-bold tracking-[-0.02em] sm:text-2xl">Pour vous</h2>
            <button onClick={() => onOpenLibrary?.()} className="flex min-h-[44px] items-center gap-1 text-[13px] font-bold text-[#7C3AED] underline underline-offset-4 dark:text-[#B9A2F1]">Tout voir<ChevronRight className="h-4 w-4" /></button>
          </div>
          <div aria-label="Filtrer par genre" className="mb-4 flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            {genres.map(genre => <button key={genre} aria-pressed={genreFilter === genre} onClick={() => setGenreFilter(genre)} className={`min-h-[36px] shrink-0 rounded-full border-[1.5px] px-4 text-[13px] font-bold transition ${genreFilter === genre ? 'border-[#ECE7F3] bg-[#7C3AED] text-[#FAF8FD]' : 'border-transparent bg-[#EAE0CE] text-[#241A14] hover:border-[#ECE7F3] dark:border-[#3A2F27] dark:bg-[#1E1814] dark:text-[#F1E8DA]'}`}>{genre}</button>)}
          </div>
          {visibleBooks.length ? <div className="grid grid-cols-3 gap-x-3 gap-y-6 sm:gap-x-5 lg:grid-cols-5">
            {visibleBooks.map((story, i) => <article key={story.id} className="min-w-0">
              <button onClick={() => onSelectStory(story)} className="group block w-full text-left" aria-label={`Découvrir ${story.title}`}>
                <img src={cover(story)} alt={story.title} onError={onCoverError(story.title)} loading="lazy" className={`aspect-[0.78] w-full rounded-[7px] border-[1.5px] border-[#ECE7F3] bg-[#EBE4FB] object-cover shadow-[3px_4px_0_rgba(36,26,20,.25)] transition group-hover:-translate-y-1 group-hover:rotate-0 dark:border-[#3A2F27] dark:bg-[#1E1814] ${i % 3 === 0 ? '-rotate-2' : i % 3 === 1 ? 'rotate-1' : '-rotate-1'}`} />
                <h3 className="mt-2 line-clamp-2 font-serif text-[13px] font-bold leading-snug tracking-[-0.01em] sm:text-base">{story.title}</h3>
              </button>
              <button onClick={() => onViewProfile?.(story.authorId)} className="mt-0.5 block max-w-full truncate text-left text-[11px] text-[#6B5A48] hover:text-[#7C3AED] dark:text-[#B8A992] sm:text-xs">{story.authorName}</button>
              <div className="mt-1 flex items-center gap-2 text-[11px] text-[#6B5A48] dark:text-[#B8A992] sm:gap-3 sm:text-xs"><span className="flex items-center gap-1"><Eye className="h-3 w-3" />{formatStat(story.reads || story.views || 0)}</span><span className="flex items-center gap-1"><Heart className="h-3 w-3 text-[#9B78EA]" />{formatStat(story.likes || 0)}</span></div>
            </article>)}
          </div> : <div className="rounded-[20px] border-[1.5px] border-dashed border-[#CDBFAE] bg-[#F5F2FD] p-6 text-center text-[14px] text-[#6B5A48] dark:border-[#3A2F27] dark:bg-[#1E1814] dark:text-[#B8A992]">{publishedStories.length ? 'Aucun récit dans ce genre pour le moment.' : 'Les premières histoires arrivent bientôt. Votre prochain coup de cœur vous attend ici.'}</div>}
        </section>
      {/* SECTION: LIVRES TÉLÉCHARGÉS (disponibles hors ligne) */}
      {offlineBooks.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 font-serif text-[20px] font-bold tracking-[-0.02em] sm:text-2xl">
            <Download className="h-5 w-5 text-[#7C3AED] dark:text-[#B9A2F1]" />
            <span>Disponibles hors ligne <span className="plume-hand text-[20px] font-normal text-[#9B78EA]">({offlineBooks.length})</span></span>
          </h2>
          <div className="flex space-x-3 overflow-x-auto pb-2 scrollbar-none lg:grid lg:grid-cols-5 lg:gap-4 lg:space-x-0 lg:overflow-visible">
            {offlineBooks.map((book) => (
              <div key={book.id} className="w-32 flex-shrink-0 lg:w-auto relative">
                <div
                  onClick={() => onSelectStory(book)}
                  className="aspect-[2/3] w-full rounded-[7px] overflow-hidden cursor-pointer bg-[#EBE4FB] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] shadow-[3px_4px_0_rgba(36,26,20,.25)] relative group"
                >
                  {book.cover && (
                    <img src={optimizedImage(book.cover, 220)} alt={book.title} onError={onCoverError(book.title)} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  )}
                  <span className="absolute top-1.5 left-1.5 rotate-[-5deg] text-[11px] bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3] font-extrabold px-1.5 py-0.5 rounded">Hors ligne</span>
                  <button
                    onClick={(e) => { e.stopPropagation(); removeDownload(book.id); }}
                    className="absolute top-0 right-0 h-11 w-11 flex items-center justify-center"
                    aria-label="Retirer le téléchargement"
                    title="Retirer le téléchargement"
                  >
                    <span className="p-1.5 rounded-full bg-[#F5F2FD] border border-[#ECE7F3] text-[#241A14] hover:bg-[#EBE4FB] transition"><Trash2 className="w-3 h-3" /></span>
                  </button>
                </div>
                <h4 onClick={() => onSelectStory(book)} className="mt-1.5 font-serif text-[13px] font-bold line-clamp-1 cursor-pointer hover:text-[#7C3AED]">{book.title}</h4>
                <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] line-clamp-1">{book.authorName}</p>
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

          <div role="dialog" aria-modal="true" aria-label="Partager le récit" className="relative w-full max-w-xl bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] rounded-t-[28px] border-t-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_-4px_24px_rgba(124,58,237,0.12)] animate-slide-up flex flex-col px-5 pt-3 space-y-5" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
            
            {/* Top little handle grip indicator */}
            <div className="w-10 h-1 bg-[#D7C9F7] dark:bg-[#3A2F27] rounded-full mx-auto" />

            <div className="flex justify-between items-center gap-3 border-b-[1.5px] border-dashed border-[#D7C9F7] dark:border-[#3A2F27] pb-3">
              <div className="text-left min-w-0">
                <span className="text-[11px] tracking-wider uppercase font-bold text-[#6A2FCF] dark:text-[#B9A2F1] block">Partager le récit</span>
                <p className="font-serif font-black text-[18px] leading-tight line-clamp-1">{shareStory.title}</p>
              </div>
              <button 
                id="close-home-share-modal"
                onClick={() => setShareStory(null)}
                aria-label="Fermer"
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
              <div className="flex-1 min-w-0 bg-white dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] p-2.5 rounded-xl text-[12px] text-[#5C4F44] dark:text-[#B8A992] font-mono truncate select-all">
                {storyShareUrl(shareStory.id)}
              </div>
              <button
                id="home-copy-link-btn"
                onClick={() => handleCopyLink(shareStory)}
                className="min-h-[44px] px-4 bg-[#7C3AED] hover:bg-[#6A2FCF] text-white rounded-full text-[13px] font-bold flex items-center gap-1.5 shrink-0 transition duration-200"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copié' : 'Copier'}</span>
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

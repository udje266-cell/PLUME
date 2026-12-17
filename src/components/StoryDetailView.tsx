import React, { useEffect, useState } from 'react';
import StoryLanguageNote from './translation/StoryLanguageNote';
import LicenseNotice from './license/LicenseNotice';
import { ArrowLeft, BookOpen, Heart, Eye, Clock, Check, Play, Bookmark, Star, Share2, ChevronRight, ChevronDown, User as UserIcon } from 'lucide-react';
import { Story, User } from '../types';
import { chapterMinutes, formatMinutes, storyMinutes } from '../utils/readingTime';
import { getBookProgress } from '../utils/readingProgress';
import { generateCoverDataUri } from '../utils/coverImage';
import { authHeaders } from '../utils/auth';
import { useTranslation } from 'react-i18next';
import ReaderToast, { useReaderToast } from './ReaderToast';
import AuthorPreviewSheet from './AuthorPreviewSheet';
import { shareStoryNative, storyShareUrl } from '../utils/share';
import { formatNumber } from '../i18n/format';
import { labelGenre, labelStatus } from '../i18n/taxonomy';
import ChapterAnnouncementCard from './announce/ChapterAnnouncementCard';
import { ChapterAnnouncement, fetchStoryAnnouncements } from '../utils/chapterAnnouncements';

/**
 * FICHE D'ŒUVRE — écran d'entrée d'un récit.
 * Cliquer sur un livre n'envoie plus directement dans le texte : on présente
 * d'abord le SYNOPSIS de l'auteur (qui n'était visible nulle part) et le
 * SOMMAIRE (chapitres, groupés par tome le cas échéant). Le lecteur choisit
 * alors son chapitre — ou reprend là où il s'était arrêté.
 */
export default function StoryDetailView({
  story,
  currentUser,
  onBack,
  onStartReading,
  onViewProfile,
  isFavorited,
  onToggleFavorite,
  readChapters = [],
  author,
  authorStoriesCount,
}: {
  story: Story;
  currentUser: User;
  onBack: () => void;
  /** Index dans story.chapters ; null = reprendre là où l'on s'était arrêté. */
  onStartReading: (chapterIndex: number | null) => void;
  onViewProfile?: (userId: string) => void;
  isFavorited?: boolean;
  onToggleFavorite?: (storyId: string) => void;
  readChapters?: string[];
  /** Profil de l'auteur s'il est deja charge (mini-fenetre « Auteur »). */
  author?: User | null;
  authorStoriesCount?: number;
}) {
  const { t } = useTranslation('detail');
  const { toast, showToast, dismiss } = useReaderToast();
  const [synopsisOpen, setSynopsisOpen] = useState(false);
  const [authorSheetOpen, setAuthorSheetOpen] = useState(false);

  // L'auteur voit AUSSI ses brouillons et chapitres programmes (apercu) ;
  // les lecteurs ne recoivent de toute facon que les chapitres publies.
  const isAuthor = story.authorId === currentUser.id;
  const chapters = (story.chapters || []).filter((c) => isAuthor || c.isPublished !== false);
  // Chapitres annonces par l'auteur (compte a rebours, « Me prevenir »).
  const [announcements, setAnnouncements] = useState<ChapterAnnouncement[]>([]);
  const [showAllAnnouncements, setShowAllAnnouncements] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetchStoryAnnouncements(story.id).then((list) => { if (!cancelled) setAnnouncements(list); }).catch(() => {});
    return () => { cancelled = true; };
  }, [story.id]);
  const progress = getBookProgress(currentUser.id, story.id);
  // Pas de position locale (nouvel appareil, réinstallation) : on interroge la
  // position SERVEUR pour proposer « Reprendre » plutôt que « Commencer ».
  const [serverChapterId, setServerChapterId] = useState<string | null>(null);
  useEffect(() => {
    if (progress) return;
    let cancelled = false;
    fetch(`/api/me/progress/${encodeURIComponent(story.id)}`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((sp) => { if (!cancelled && sp?.chapterId) setServerChapterId(sp.chapterId); })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.id]);
  // Les index de progression portent sur story.chapters ; le sommaire n'affiche
  // que les chapitres publiés -> on raisonne par identifiant de chapitre.
  const startedChapterId = progress
    ? (progress.chapterIndex > 0 || (progress.percent || 0) > 0 ? (story.chapters || [])[progress.chapterIndex]?.id : undefined)
    : serverChapterId || undefined;
  // Une « vue » de la fiche (comptee par le serveur : 1 par visiteur / 6 h,
  // jamais l'auteur).
  useEffect(() => {
    if (story.authorId === currentUser.id) return;
    fetch(`/api/stories/${encodeURIComponent(story.id)}/view`, { method: 'POST', headers: authHeaders() }).catch(() => {});
  }, [story.id, story.authorId, currentUser.id]);
  const startedIndex = Math.max(0, chapters.findIndex((c) => c.id === startedChapterId));
  const hasStarted = !!startedChapterId && chapters.some((c) => c.id === startedChapterId);
  const genres = (Array.isArray(story.genres) && story.genres.length ? story.genres : [story.genre]).filter(Boolean);

  // Regroupement par tome quand l'œuvre est structurée en volumes.
  const tomes = (story.tomes || []).slice().sort((a, b) => a.order - b.order);
  const useTomes = story.structure === 'tomes' && tomes.length > 0;
  const groups = useTomes
    ? [
        ...tomes.map((tome) => ({ key: tome.id, title: tome.title, items: chapters.filter((c) => c.tomeId === tome.id) })),
        // Hors tome, ou tome inconnu de cette copie du récit : jamais de chapitre caché.
        { key: '__none__', title: t('noTome'), items: chapters.filter((c) => !c.tomeId || !tomes.some((tome) => tome.id === c.tomeId)) },
      ].filter((g) => g.items.length > 0)
    : [{ key: '__all__', title: '', items: chapters }];

  const chapterNumber = (chapterId: string) => chapters.findIndex((c) => c.id === chapterId);

  const coverSrc = story.cover || generateCoverDataUri(story.title);
  const year = story.publishDate ? new Date(story.publishDate).getFullYear() : NaN;
  const readCount = chapters.filter((c) => readChapters.includes(c.id)).length;
  const firstIndex = (story.chapters || []).findIndex((c) => c.id === chapters[0]?.id);
  const handleShare = async () => {
    const url = storyShareUrl(story.id);
    const data = { title: story.title, text: t('shareText', { title: story.title, author: story.authorName }), url };
    if (await shareStoryNative(data)) return;
    try {
      await navigator.clipboard.writeText(`${data.text} ${url}`);
      showToast(t('shareCopied'));
    } catch {
      showToast(t('shareFailed'), 'error');
    }
  };
  const pill = 'flex min-h-[44px] items-center gap-1.5 rounded-full bg-white dark:bg-[#1E1814] px-4 text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA] shadow-[0_1px_6px_rgba(124,58,237,0.08)] transition hover:bg-[#F5F2FD] dark:hover:bg-[#2A221C]';
  const roundBtn = 'flex h-11 w-11 items-center justify-center rounded-full bg-[#14100D]/45 text-white backdrop-blur-md transition hover:bg-[#14100D]/60';

  return (
    <div className="min-h-screen bg-[#FAF8FD] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] pb-32">
      {/* Bannière : image dédiée si fournie, sinon couverture floutée */}
      <div className="relative h-[220px] overflow-hidden rounded-b-[28px] bg-[#EBE4FB] dark:bg-[#1E1814]">
        {story.bannerImage
          ? <img src={story.bannerImage} alt="" aria-hidden referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" />
          : <img src={coverSrc} alt="" aria-hidden referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full scale-125 object-cover blur-xl opacity-80" />}
        <div className="absolute inset-0 bg-gradient-to-b from-[#14100D]/25 via-transparent to-[#FAF8FD]/30 dark:to-[#14100D]/50" />
        <div className="relative max-w-2xl mx-auto px-4 flex items-center gap-2" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
          <button onClick={onBack} aria-label={t('common:back')} className={roundBtn}><ArrowLeft className="rtl:rotate-180 w-5 h-5" /></button>
          {story.rating > 0 && (
            <span className="ms-auto flex items-center gap-1 rounded-full bg-[#14100D]/45 px-3 py-1.5 text-[12px] font-bold text-white backdrop-blur-md">
              <Star className="w-3.5 h-3.5 text-[#F5B941]" fill="currentColor" />{formatNumber(story.rating, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
            </span>
          )}
          {onToggleFavorite && (
            <button
              onClick={() => onToggleFavorite(story.id)}
              aria-label={isFavorited ? t('unfavorite') : t('favorite')}
              aria-pressed={!!isFavorited}
              className={`${roundBtn} ${story.rating > 0 ? '' : 'ms-auto'}`}
            >
              <Bookmark className="w-5 h-5" fill={isFavorited ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 space-y-7">
        {/* Couverture qui chevauche + titre */}
        <div className="flex gap-4 -mt-[92px] relative">
          <img
            src={coverSrc}
            alt={story.title}
            referrerPolicy="no-referrer"
            className="w-[118px] h-[176px] shrink-0 rounded-[14px] object-cover shadow-[0_8px_24px_rgba(36,26,20,0.18)] ring-4 ring-[#FAF8FD] dark:ring-[#14100D]"
          />
          <div className="min-w-0 flex-1 pt-[100px]">
            <h1 className="font-serif text-[24px] font-semibold leading-[1.1] tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1] line-clamp-2 text-balance">{story.title}</h1>
          </div>
        </div>

        <div className="-mt-3 space-y-1">
          <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">
            <button onClick={() => onViewProfile?.(story.authorId)} className="min-h-[32px] font-bold underline-offset-4 hover:underline hover:text-[#7C3AED] dark:hover:text-[#B9A2F1]">
              {story.authorName}
            </button>
            {!Number.isNaN(year) && <> – {year}</>}
            {' – '}{labelStatus(story.status === 'Publié' ? 'Publié' : 'Brouillon')}
          </p>
          {genres.length > 0 && <p className="text-[13px] text-[#9A8F86]">{genres.map((g) => labelGenre(g)).join(' – ')}</p>}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[12px] font-semibold text-[#9A8F86]">
            <span className="flex items-center gap-1"><BookOpen className="w-3.5 h-3.5" />{t('chapterCount', { count: formatNumber(chapters.length) })}</span>
            <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{formatMinutes(storyMinutes(story))}</span>
            <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" />{formatNumber(story.reads || 0)}</span>
            <span className="flex items-center gap-1"><Heart className="w-3.5 h-3.5" />{formatNumber((story.likes || 0) + (story.chapterLikes || 0))}</span>
            <StoryLanguageNote language={story.language} allowTranslation={story.allowTranslation} />
            <LicenseNotice license={story.license} author={story.authorName} date={story.publishDate} className="mt-1" />
          </div>
        </div>

        {/* Synopsis */}
        {story.description?.trim() && (
          <div>
            <p className={`font-serif italic text-[15px] leading-relaxed text-[#6B5A48] dark:text-[#CFC3B2] whitespace-pre-line ${synopsisOpen ? '' : 'line-clamp-5'}`}>
              {story.description}
            </p>
            {story.description.length > 260 && (
              <button onClick={() => setSynopsisOpen((v) => !v)} className="min-h-[44px] text-[13px] font-bold text-[#7C3AED] dark:text-[#B9A2F1]">
                {synopsisOpen ? t('showLess') : t('readMore')}
              </button>
            )}
          </div>
        )}

        {/* Puces d'action */}
        <div className="flex flex-wrap gap-2">
          {chapters.length > 0 && (
            <button className={pill} onClick={() => onStartReading(hasStarted ? null : firstIndex)}><BookOpen className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />{t('read')}</button>
          )}
          {onToggleFavorite && (
            <button className={pill} onClick={() => onToggleFavorite(story.id)}>
              <Bookmark className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" fill={isFavorited ? 'currentColor' : 'none'} />{isFavorited ? t('inFavorites') : t('favoriteShort')}
            </button>
          )}
          <button className={pill} onClick={handleShare}><Share2 className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />{t('share')}</button>
          {onViewProfile && (
            <button className={pill} onClick={() => setAuthorSheetOpen(true)}><UserIcon className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />{t('author')}</button>
          )}
        </div>

        {/* Annonces : seul le PROCHAIN chapitre est deplie ; les suivants se
            rangent derriere un bouton (un auteur peut en programmer beaucoup). */}
        {announcements.slice(0, showAllAnnouncements ? undefined : 1).map((a) => (
          <ChapterAnnouncementCard key={a.chapterId} announcement={a} canRemind={story.authorId !== currentUser.id} onError={(m) => showToast(m, 'error')} />
        ))}
        {announcements.length > 1 && (
          <button
            type="button"
            onClick={() => setShowAllAnnouncements((v) => !v)}
            aria-expanded={showAllAnnouncements}
            className="w-full min-h-[44px] rounded-full border border-[#D7C9F7] dark:border-[#3A2F27] text-[13px] font-bold text-[#5626A8] dark:text-[#D7C9F7] inline-flex items-center justify-center gap-1.5"
          >
            {showAllAnnouncements ? t('announce.showLess') : t('announce.showMore', { count: announcements.length - 1 })}
            <ChevronDown className={`w-4 h-4 transition-transform ${showAllAnnouncements ? 'rotate-180' : ''}`} aria-hidden />
          </button>
        )}

        {/* Liste des chapitres (groupés par tome si besoin) */}
        <section className="rounded-[20px] bg-[#F3EFF9] dark:bg-[#1E1814] p-4">
          <div className="flex items-baseline justify-between mb-2">
            <h2 className="font-serif text-[20px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1]">
              {useTomes ? t('tomesAndChapters') : t('chapterList')}
            </h2>
            {chapters.length > 0 && <span className="text-[12px] text-[#9A8F86]">{t('readCount', { read: formatNumber(readCount), total: formatNumber(chapters.length) })}</span>}
          </div>
          {chapters.length === 0 ? (
            <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] py-6 text-center">{t('noChapters')}</p>
          ) : (
            <div className="space-y-4">
              {groups.map((g) => (
                <div key={g.key}>
                  {g.title && <h3 className="font-serif italic text-[16px] font-semibold text-[#6A2FCF] dark:text-[#B9A2F1] mt-2 mb-1">{g.title}</h3>}
                  <div className="divide-y divide-[#ECE7F3] dark:divide-[#3A2F27]">
                    {g.items.map((ch) => {
                      const idx = chapterNumber(ch.id);
                      const isRead = readChapters.includes(ch.id);
                      const isCurrent = hasStarted && idx === startedIndex;
                      return (
                        <button
                          key={ch.id}
                          onClick={() => onStartReading(isCurrent ? null : (story.chapters || []).findIndex((c) => c.id === ch.id))}
                          aria-label={isRead ? t('chapterAriaRead', { n: formatNumber(idx + 1), title: ch.title }) : t('chapterAria', { n: formatNumber(idx + 1), title: ch.title })}
                          className="w-full min-h-[56px] text-start py-3 flex items-center gap-3 rounded-[10px] transition hover:bg-[#EBE4FB]/60 dark:hover:bg-[#2A221C]"
                        >
                          <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${isRead ? 'bg-[#7C3AED] text-white dark:bg-[#B9A2F1] dark:text-[#14100D]' : 'bg-[#D7C9F7]/60 text-[#B9A2F1] dark:bg-[#3A2F27] dark:text-[#6B5A48]'}`}>
                            <Check className="w-3.5 h-3.5" strokeWidth={3} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={`block text-[14px] font-semibold truncate ${isCurrent ? 'text-[#7C3AED] dark:text-[#B9A2F1]' : ''}`}>{t('chapterTitle', { n: formatNumber(idx + 1), title: ch.title })}</span>
                            <span className="flex items-center gap-1.5 text-[12px] text-[#9A8F86]">
                              <span className="truncate">{isCurrent ? t('inProgressTime', { time: formatMinutes(chapterMinutes(ch)) }) : t('readTime', { time: formatMinutes(chapterMinutes(ch)) })}</span>
                              {ch.isPublished === false && (
                                <span className="shrink-0 rounded-full bg-[#FFF3CC] text-[#6B4A06] dark:bg-[#3A2F1A] dark:text-[#F7C85C] px-2 py-0.5 text-[11px] font-bold">
                                  {ch.scheduledAt && Date.parse(ch.scheduledAt) > Date.now() ? t('preview.scheduledBadge') : t('preview.draftBadge')}
                                </span>
                              )}
                            </span>
                          </span>
                          <ChevronRight className="rtl:rotate-180 w-5 h-5 shrink-0 text-[#B9A2F1]" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bouton fixe : continuer / commencer */}
      {chapters.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-50 pointer-events-none">
          <div className="max-w-2xl mx-auto pointer-events-auto rounded-t-[24px] bg-[#9B78EA] dark:bg-[#6A2FCF]">
            <button
              onClick={() => onStartReading(hasStarted ? null : firstIndex)}
              className="w-full min-h-[60px] flex items-center justify-center gap-2 rounded-t-[24px] bg-[#9B78EA] dark:bg-[#6A2FCF] text-white text-[16px] font-bold shadow-[0_-4px_20px_rgba(124,58,237,0.15)] transition active:bg-[#7C3AED]"
              style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            >
              <Play className="w-4 h-4" fill="currentColor" />
              {hasStarted ? t('continue', { n: formatNumber(startedIndex + 1), total: formatNumber(chapters.length) }) : t('start')}
            </button>
          </div>
        </div>
      )}
      {authorSheetOpen && onViewProfile && (
        <AuthorPreviewSheet
          authorId={story.authorId}
          knownAuthor={author}
          fallbackName={story.authorName}
          storiesCount={authorStoriesCount}
          onClose={() => setAuthorSheetOpen(false)}
          onViewProfile={onViewProfile}
        />
      )}
      <ReaderToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}

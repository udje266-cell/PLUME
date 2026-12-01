import React, { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Heart, Eye, Clock, Check, Play, Bookmark } from 'lucide-react';
import { Story, User } from '../types';
import { chapterMinutes, formatMinutes, storyMinutes } from '../utils/readingTime';
import { getBookProgress } from '../utils/readingProgress';
import { generateCoverDataUri } from '../utils/coverImage';
import { authHeaders } from '../utils/auth';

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
}) {
  const [synopsisOpen, setSynopsisOpen] = useState(false);

  const chapters = (story.chapters || []).filter((c) => c.isPublished !== false);
  const progress = getBookProgress(currentUser.id, story.id);
  // Pas de position locale (nouvel appareil, réinstallation) : on interroge la
  // position SERVEUR pour proposer « Reprendre » plutôt que « Commencer ».
  const [serverChapterId, setServerChapterId] = useState<string | null>(null);
  useEffect(() => {
    if (progress) return;
    let cancelled = false;
    fetch(`/api/me/progress/${story.id}`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((sp) => { if (!cancelled && sp?.chapterId) setServerChapterId(sp.chapterId); })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.id]);
  // Les index de progression portent sur story.chapters ; le sommaire n'affiche
  // que les chapitres publiés -> on raisonne par identifiant de chapitre.
  const startedChapterId = progress
    ? (progress.chapterIndex > 0 || (progress.percent || 0) > 0 ? story.chapters[progress.chapterIndex]?.id : undefined)
    : serverChapterId || undefined;
  const startedIndex = Math.max(0, chapters.findIndex((c) => c.id === startedChapterId));
  const hasStarted = !!startedChapterId && chapters.some((c) => c.id === startedChapterId);
  const genres = (Array.isArray(story.genres) && story.genres.length ? story.genres : [story.genre]).filter(Boolean);

  // Regroupement par tome quand l'œuvre est structurée en volumes.
  const tomes = (story.tomes || []).slice().sort((a, b) => a.order - b.order);
  const useTomes = story.structure === 'tomes' && tomes.length > 0;
  const groups = useTomes
    ? [
        ...tomes.map((t) => ({ key: t.id, title: t.title, items: chapters.filter((c) => c.tomeId === t.id) })),
        { key: '__none__', title: 'Hors tome', items: chapters.filter((c) => !c.tomeId) },
      ].filter((g) => g.items.length > 0)
    : [{ key: '__all__', title: '', items: chapters }];

  const chapterNumber = (chapterId: string) => chapters.findIndex((c) => c.id === chapterId);

  return (
    <div className="min-h-screen bg-[#FAF8FD] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] pb-28">
      {/* En-tête */}
      <div className="sticky top-0 z-30 bg-[#FAF8FD]/95 dark:bg-[#14100D]/95 border-b-[1.5px] border-[#ECE7F3]/15 dark:border-[#3A2F27]" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
        <div className="max-w-2xl mx-auto px-4 py-2 flex items-center gap-3">
          <button onClick={onBack} className="flex min-h-[44px] items-center gap-1.5 text-[14px] font-bold text-[#241A14] dark:text-[#F1E8DA] underline-offset-4 hover:underline">
            <ArrowLeft className="w-5 h-5" /> Retour
          </button>
          {onToggleFavorite && (
            <button
              onClick={() => onToggleFavorite(story.id)}
              className={`ml-auto flex min-h-[40px] items-center gap-1.5 px-3.5 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] text-[13px] font-bold transition ${isFavorited ? 'bg-[#EBE4FB] text-[#241A14]' : 'bg-[#FBF7EF] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA]'}`}
            >
              <Bookmark className="w-4 h-4" fill={isFavorited ? 'currentColor' : 'none'} /> {isFavorited ? 'En favori' : 'Favori'}
            </button>
          )}
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-8">
        {/* Couverture + titre */}
        <div className="flex gap-5">
          <div className="relative shrink-0 pt-1">
            <img
              src={story.cover || generateCoverDataUri(story.title)}
              alt={story.title}
              referrerPolicy="no-referrer"
              className="w-[112px] h-[166px] -rotate-2 rounded-[8px] object-cover border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] shadow-[3px_4px_0_rgba(36,26,20,.25)]"
            />
            {genres[0] && (
              <span className="absolute -bottom-2 -right-3 max-w-[120px] truncate rotate-[6deg] rounded-md bg-[#EBE4FB] px-2 py-0.5 text-[11px] font-extrabold text-[#241A14] shadow-[1.5px_1.5px_0_#241A14]">{genres[0]}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-serif text-[27px] font-bold leading-[1.02] tracking-[-0.03em] text-balance">{story.title}</h1>
            <button
              onClick={() => onViewProfile?.(story.authorId)}
              className="mt-1 min-h-[32px] text-[14px] text-[#6B5A48] dark:text-[#B8A992] underline-offset-4 hover:underline hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] transition"
            >
              Par {story.authorName}
            </button>
            {genres.length > 1 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {genres.slice(1).map((g) => (
                  <span key={g} className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#EAE0CE] dark:bg-[#1E1814] border border-[#CDBFAE] dark:border-[#3A2F27]">{g}</span>
                ))}
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-bold text-[#6B5A48] dark:text-[#B8A992]">
              <span className="flex items-center gap-1"><BookOpen className="w-3.5 h-3.5" />{chapters.length} chapitre{chapters.length > 1 ? 's' : ''}</span>
              <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{formatMinutes(storyMinutes(story))}</span>
              <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" />{story.reads || 0}</span>
              <span className="flex items-center gap-1"><Heart className="w-3.5 h-3.5" />{story.likes || 0}</span>
            </div>
          </div>
        </div>

        {/* Bouton principal : commencer ou reprendre */}
        {chapters.length > 0 && (
          <div>
            <button
              onClick={() => onStartReading(hasStarted ? null : story.chapters.findIndex((c) => c.id === chapters[0]?.id))}
              className="w-full min-h-[52px] flex items-center justify-center gap-2 px-5 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] text-[#241A14] text-[15px] font-extrabold shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-[4px_4px_0_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition"
            >
              <Play className="w-4 h-4" fill="currentColor" />
              {hasStarted ? `Reprendre au chapitre ${startedIndex + 1}` : 'Commencer la lecture'}
            </button>
            <p className="plume-hand mt-2 -rotate-1 text-center text-[20px] leading-none text-[#6B5A48] dark:text-[#B8A992]">
              {hasStarted ? 'on garde ta page au chaud' : 'installe-toi, la première page t’attend'}
            </p>
          </div>
        )}

        {/* Synopsis */}
        {story.description?.trim() && (
          <section className="rounded-[20px] bg-[#FBF7EF] dark:bg-[#1E1814] border border-[#CDBFAE] dark:border-[#3A2F27] p-4">
            <h2 className="font-serif text-[22px] font-bold tracking-[-0.02em] mb-2">Synopsis</h2>
            <p className={`text-[15px] leading-relaxed text-[#3A2E25] dark:text-[#E3D8C7] whitespace-pre-line ${synopsisOpen ? '' : 'line-clamp-6'}`}>
              {story.description}
            </p>
            {story.description.length > 320 && (
              <button onClick={() => setSynopsisOpen((v) => !v)} className="mt-1.5 min-h-[36px] text-[13px] font-bold text-[#7C3AED] dark:text-[#B9A2F1] underline underline-offset-4">
                {synopsisOpen ? 'Réduire' : 'Lire la suite'}
              </button>
            )}
          </section>
        )}

        {/* Sommaire : chapitres (groupés par tome si besoin) */}
        <section>
          <h2 className="font-serif text-[22px] font-bold tracking-[-0.02em] mb-3">
            {useTomes ? 'Tomes & chapitres' : 'Chapitres'}
          </h2>
          {chapters.length === 0 ? (
            <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] py-6 text-center">Aucun chapitre publié pour l'instant.</p>
          ) : (
            <div className="space-y-5">
              {groups.map((g) => (
                <div key={g.key}>
                  {g.title && (
                    <h3 className="font-serif italic text-[17px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1] mb-2">{g.title}</h3>
                  )}
                  <div className="rounded-[20px] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FBF7EF] dark:bg-[#1E1814] divide-y divide-[#241A14]/10 dark:divide-[#3A2F27] overflow-hidden">
                    {g.items.map((ch) => {
                      const idx = chapterNumber(ch.id);
                      const isRead = readChapters.includes(ch.id);
                      const isCurrent = hasStarted && idx === startedIndex;
                      return (
                        <button
                          key={ch.id}
                          onClick={() => onStartReading(isCurrent ? null : story.chapters.findIndex((c) => c.id === ch.id))}
                          className={`w-full min-h-[56px] text-left px-4 py-3 flex items-center gap-3 transition hover:bg-[#EAE0CE] dark:hover:bg-[#2A221C] ${isCurrent ? 'bg-[#FFF3C4] dark:bg-[#2A2312]' : ''}`}
                        >
                          <span className={`w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-extrabold shrink-0 ${isRead ? 'bg-[#7C3AED] text-[#FBF7EF] dark:bg-[#B9A2F1] dark:text-[#14100D]' : 'border border-[#CDBFAE] dark:border-[#3A2F27] text-[#6B5A48] dark:text-[#B8A992]'}`}>
                            {isRead ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-serif text-[16px] font-semibold tracking-[-0.01em] truncate">{ch.title}</span>
                            <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{formatMinutes(chapterMinutes(ch))} de lecture</span>
                          </span>
                          {isCurrent && <span className="shrink-0 rotate-[4deg] rounded-md bg-[#EBE4FB] px-1.5 py-0.5 text-[11px] font-extrabold text-[#241A14] shadow-[1.5px_1.5px_0_#241A14]">En cours</span>}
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
    </div>
  );
}

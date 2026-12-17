/**
 * Rubrique « Bientot » de l'accueil : chapitres annonces des livres de la
 * bibliotheque du lecteur et des auteurs qu'il suit.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, ChevronDown } from 'lucide-react';
import { Story } from '../../types';
import { ChapterAnnouncement, fetchUpcomingAnnouncements, setChapterReminder } from '../../utils/chapterAnnouncements';
import { formatNumber } from '../../i18n/format';

const FOLD_KEY = 'plume_upcoming_folded';
const MAX_BOOKS = 5;
const COVER_W = 220;
function readFolded(): boolean {
  try { return localStorage.getItem(FOLD_KEY) === '1'; } catch { return false; }
}
function writeFolded(v: boolean) {
  try { localStorage.setItem(FOLD_KEY, v ? '1' : '0'); } catch { /* stockage indisponible */ }
}

/** « dans 3 j 2 h », « dans 5 h », « dans 12 min » selon le temps restant. */
function inLabel(t: (k: string, o?: any) => string, ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return t('upcoming.inMinutes', { m: min });
  const h = Math.floor(min / 60);
  if (h < 24) return t('upcoming.inHours', { h });
  return t('upcoming.inDays', { d: Math.floor(h / 24), h: h % 24 });
}

export default function UpcomingRow({ stories, cover, onSelect, title, currentUserId }: {
  stories: Story[];
  cover: (story: Story, width: number) => string;
  onSelect: (story: Story) => void;
  title: (label: string) => React.ReactNode;
  /** Pas de cloche sur ses propres livres. */
  currentUserId?: string;
}) {
  const { t } = useTranslation('home');
  const [items, setItems] = useState<ChapterAnnouncement[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetchUpcomingAnnouncements().then((list) => { if (!cancelled) setItems(list); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const [folded, setFolded] = useState(readFolded);
  const [busy, setBusy] = useState<string | null>(null);
  // Active / retire « Me prevenir » sur le prochain chapitre, sans quitter l'accueil.
  const toggleReminder = async (a: ChapterAnnouncement) => {
    if (busy) return;
    setBusy(a.chapterId);
    const on = !a.reminded;
    setItems((list) => list.map((x) => (x.chapterId === a.chapterId ? { ...x, reminded: on } : x)));
    try {
      const updated = await setChapterReminder(a.chapterId, on);
      if (updated) setItems((list) => list.map((x) => (x.chapterId === a.chapterId ? { ...x, ...updated } : x)));
    } catch {
      setItems((list) => list.map((x) => (x.chapterId === a.chapterId ? { ...x, reminded: !on } : x)));
    } finally {
      setBusy(null);
    }
  };
  const toggleFold = () => setFolded((f) => { writeFolded(!f); return !f; });

  // Une ligne PAR LIVRE (prochain chapitre + nombre d'autres annonces) : un
  // auteur qui programme 10 chapitres ne remplit plus tout l'accueil.
  const byId = new Map(stories.map((s) => [s.id, s]));
  const groups = new Map<string, { story: Story; next: ChapterAnnouncement; more: number; reminded: boolean }>();
  for (const a of [...items].sort((x, y) => Date.parse(x.scheduledAt) - Date.parse(y.scheduledAt))) {
    const story = byId.get(a.storyId);
    if (!story || Date.parse(a.scheduledAt) <= Date.now()) continue;
    const g = groups.get(a.storyId);
    if (g) g.more += 1; else groups.set(a.storyId, { story, next: a, more: 0, reminded: !!a.reminded });
  }
  const rows = [...groups.values()];
  if (!rows.length) return null;
  const total = rows.reduce((n, r) => n + 1 + r.more, 0);

  return (
    <section aria-label={t('upcoming.title')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">{title(t('upcoming.title'))}</div>
        <button
          type="button"
          onClick={toggleFold}
          aria-expanded={!folded}
          aria-controls="home-upcoming-list"
          aria-label={folded ? t('upcoming.show', { count: total }) : t('upcoming.hide')}
          title={folded ? t('upcoming.show', { count: total }) : t('upcoming.hide')}
          className="-me-1 flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-full px-2 text-[13px] font-bold text-[#7C3AED] dark:text-[#B9A2F1]"
        >
          {folded && <span className="rounded-full bg-[#EBE4FB] dark:bg-[#2A221C] px-2 py-0.5">{formatNumber(total)}</span>}
          <ChevronDown className={`w-4 h-4 transition-transform ${folded ? '' : 'rotate-180'}`} aria-hidden />
        </button>
      </div>
      {!folded && (
      <div id="home-upcoming-list" className="-mx-[18px] flex snap-x snap-mandatory gap-3 overflow-x-auto px-[18px] pb-2 scrollbar-none sm:-mx-7 sm:px-7 lg:mx-0 lg:px-0">
        {rows.slice(0, MAX_BOOKS).map(({ story, next: a, more, reminded }) => (
          <article key={story.id} className="relative flex w-[82%] max-w-[380px] shrink-0 snap-start gap-3.5 rounded-[20px] bg-[#F3EFF9] p-3 dark:bg-[#1E1814]">
            <button type="button" onClick={() => onSelect(story)} aria-label={story.title} className="h-[150px] w-[100px] shrink-0 overflow-hidden rounded-[12px] shadow-[0_4px_14px_rgba(36,26,20,.14)]">
              <img src={cover(story, COVER_W)} alt="" className="h-full w-full object-cover" />
            </button>
            <button type="button" onClick={() => onSelect(story)} className="flex min-w-0 flex-1 flex-col py-0.5 pe-9 text-start">
              <span className="line-clamp-2 font-serif text-[16px] font-semibold leading-snug text-[#241A14] dark:text-[#F1E8DA]">{story.title}</span>
              <span className="mt-1 text-[13px] font-bold text-[#7C3AED] dark:text-[#B9A2F1]">{t('upcoming.chapterIn', { n: formatNumber(a.number), when: inLabel(t, Date.parse(a.scheduledAt) - Date.now()) })}</span>
              {a.teaser && <span className="mt-1.5 line-clamp-3 font-serif text-[12px] italic leading-snug text-[#6B5A48] dark:text-[#B8A992]">{a.teaser}</span>}
              {more > 0 && <span className="mt-auto pt-1.5 text-[12px] font-bold text-[#6B5A48] dark:text-[#B8A992]">{t('upcoming.more', { count: more })}</span>}
            </button>
            {/* Cloche : « Me prevenir » directement depuis l'accueil (prochain chapitre). */}
            {(!currentUserId || story.authorId !== currentUserId) && (
              <button
                type="button"
                onClick={() => { void toggleReminder(a); }}
                disabled={busy === a.chapterId}
                aria-pressed={reminded}
                aria-label={reminded ? t('upcoming.reminderOn') : t('upcoming.reminderOff')}
                title={reminded ? t('upcoming.reminderOn') : t('upcoming.reminderOff')}
                className="absolute end-1 top-1 flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-50"
              >
                <Bell className={`w-5 h-5 ${reminded ? 'text-[#7C3AED] dark:text-[#B9A2F1]' : 'text-[#B7ABA0]'}`} fill={reminded ? 'currentColor' : 'none'} aria-hidden />
              </button>
            )}
          </article>
        ))}
      </div>
      )}
    </section>
  );
}

/**
 * Rubrique « Bientot » de l'accueil : chapitres annonces des livres de la
 * bibliotheque du lecteur et des auteurs qu'il suit.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell } from 'lucide-react';
import { Story } from '../../types';
import { ChapterAnnouncement, fetchUpcomingAnnouncements } from '../../utils/chapterAnnouncements';
import { formatNumber } from '../../i18n/format';

/** « dans 3 j 2 h », « dans 5 h », « dans 12 min » selon le temps restant. */
function inLabel(t: (k: string, o?: any) => string, ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return t('upcoming.inMinutes', { m: min });
  const h = Math.floor(min / 60);
  if (h < 24) return t('upcoming.inHours', { h });
  return t('upcoming.inDays', { d: Math.floor(h / 24), h: h % 24 });
}

export default function UpcomingRow({ stories, cover, onSelect, title }: {
  stories: Story[];
  cover: (story: Story, width: number) => string;
  onSelect: (story: Story) => void;
  title: (label: string) => React.ReactNode;
}) {
  const { t } = useTranslation('home');
  const [items, setItems] = useState<ChapterAnnouncement[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetchUpcomingAnnouncements().then((list) => { if (!cancelled) setItems(list); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const byId = new Map(stories.map((s) => [s.id, s]));
  const rows = items
    .map((a) => ({ a, story: byId.get(a.storyId) }))
    .filter((r): r is { a: ChapterAnnouncement; story: Story } => !!r.story && Date.parse(r.a.scheduledAt) > Date.now());
  if (!rows.length) return null;

  return (
    <section aria-label={t('upcoming.title')}>
      {title(t('upcoming.title'))}
      <div className="space-y-2">
        {rows.slice(0, 5).map(({ a, story }) => (
          <button
            key={a.chapterId}
            type="button"
            onClick={() => onSelect(story)}
            className="w-full flex items-center gap-3 rounded-[16px] bg-[#F3EFF9] dark:bg-[#1E1814] p-2.5 text-start"
          >
            <img src={cover(story, 120)} alt="" className="h-[60px] w-[42px] shrink-0 rounded-[8px] object-cover" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-serif text-[15px] font-semibold text-[#241A14] dark:text-[#F1E8DA]">{story.title}</span>
              <span className="block truncate text-[12px] text-[#6B5A48] dark:text-[#B8A992]">
                {t('upcoming.chapterIn', { n: formatNumber(a.number), when: inLabel(t, Date.parse(a.scheduledAt) - Date.now()) })}
              </span>
            </span>
            <Bell
              className={`w-5 h-5 shrink-0 ${a.reminded ? 'text-[#7C3AED] dark:text-[#B9A2F1]' : 'text-[#B7ABA0]'}`}
              fill={a.reminded ? 'currentColor' : 'none'}
              aria-label={a.reminded ? t('upcoming.reminderOn') : t('upcoming.reminderOff')}
            />
          </button>
        ))}
      </div>
    </section>
  );
}

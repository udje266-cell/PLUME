/**
 * Carte d'annonce d'un chapitre programme sur la fiche du livre : compte a
 * rebours en direct, accroche de l'auteur, « Me prevenir » et nombre de
 * lecteurs qui attendent.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, Check, Users } from 'lucide-react';
import { ChapterAnnouncement, countdownParts, setChapterReminder } from '../../utils/chapterAnnouncements';
import { formatNumber } from '../../i18n/format';

const pad = (n: number) => String(n).padStart(2, '0');

export default function ChapterAnnouncementCard({ announcement, canRemind = true, onError }: {
  announcement: ChapterAnnouncement;
  /** Faux pour l'auteur du livre : il voit l'annonce, sans s'y inscrire. */
  canRemind?: boolean;
  onError?: (message: string) => void;
}) {
  const { t, i18n } = useTranslation('detail');
  const [state, setState] = useState(announcement);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => setState(announcement), [announcement]);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const at = new Date(state.scheduledAt);
  const left = countdownParts(at.getTime() - now);
  const cells = [
    { value: String(left.days), label: t('announce.days') },
    { value: pad(left.hours), label: t('announce.hours') },
    { value: pad(left.minutes), label: t('announce.minutes') },
    { value: pad(left.seconds), label: t('announce.seconds') },
  ];

  const toggle = async () => {
    if (busy) return;
    const next = !state.reminded;
    const before = state;
    setBusy(true);
    setState({ ...state, reminded: next, waiting: Math.max(0, state.waiting + (next ? 1 : -1)) });
    try {
      const fresh = await setChapterReminder(state.chapterId, next);
      if (fresh) setState(fresh);
    } catch {
      setState(before);
      onError?.(t('announce.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={t('announce.aria', { n: formatNumber(state.number) })} className="rounded-[20px] border border-[#D7C9F7] dark:border-[#3A2F27] bg-white dark:bg-[#1A1511] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-[#EFE9F7] dark:bg-[#2A221C] px-3 py-1 text-[12px] font-bold text-[#5626A8] dark:text-[#D7C9F7]">{t('announce.soon')}</span>
        <span className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{at.toLocaleString(i18n.language, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
      </div>
      <h3 className="font-serif text-[17px] font-semibold text-[#241A14] dark:text-[#F1E8DA]">
        {state.title
          ? t('announce.titled', { n: formatNumber(state.number), title: state.title })
          : t('announce.mystery', { n: formatNumber(state.number) })}
      </h3>
      {state.teaser && <p className="font-serif italic text-[14px] text-[#6B5A48] dark:text-[#B8A992]">« {state.teaser} »</p>}
      {left.done ? (
        <p className="text-[14px] font-bold text-[#7C3AED] dark:text-[#B9A2F1]">{t('announce.imminent')}</p>
      ) : (
        <div role="timer" aria-live="off" className="grid grid-cols-4 gap-1.5 text-center">
          {cells.map((c) => (
            <div key={c.label} className="rounded-xl bg-[#F3EFF9] dark:bg-[#1E1814] py-2">
              <div className="text-[20px] font-bold tabular-nums text-[#241A14] dark:text-[#F1E8DA]">{c.value}</div>
              <div className="text-[11px] text-[#6B5A48] dark:text-[#B8A992]">{c.label}</div>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-[13px] text-[#6B5A48] dark:text-[#B8A992]">
          <Users className="w-4 h-4" aria-hidden />{t('announce.waiting', { count: state.waiting, n: formatNumber(state.waiting) })}
        </span>
        {canRemind && !left.done && (
          <button
            type="button"
            onClick={toggle}
            disabled={busy}
            aria-pressed={state.reminded}
            className={`min-h-[44px] px-4 rounded-full text-[13px] font-bold flex items-center gap-1.5 disabled:opacity-60 ${state.reminded
              ? 'border border-[#7C3AED] text-[#5626A8] dark:text-[#D7C9F7]'
              : 'bg-[#7C3AED] text-white'}`}
          >
            {state.reminded ? <Check className="w-4 h-4" aria-hidden /> : <Bell className="w-4 h-4" aria-hidden />}
            {state.reminded ? t('announce.reminded') : t('announce.remind')}
          </button>
        )}
      </div>
    </section>
  );
}

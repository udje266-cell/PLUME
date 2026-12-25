import { useEffect, useState } from 'react';
import { authHeaders } from '../utils/auth';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '../i18n/format';

type Row = {
  userId: string; chapterId: string; progressPercent: number;
  user: { username: string }; story: { title: string }; chapter: { title: string };
};

function clampPercent(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(Math.min(100, Math.max(0, n))) : 0;
}

/** Socket invalidations plus a fallback refresh, with fresh authorization each time. */
export default function LiveReadingProgress({ userId, storyId, groupId, embedded = false, excludeUserId }: {
  userId?: string; storyId?: string; groupId?: string; embedded?: boolean;
  /** Utilisateur courant : jamais affiché (on ne se voit pas lire soi-même). */
  excludeUserId?: string;
}) {
  const { t } = useTranslation('misc');
  const [allRows, setRows] = useState<Row[]>([]);
  const rows = excludeUserId ? allRows.filter(r => r.userId !== excludeUserId) : allRows;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let loading = false;
    let again = false;
    setRows([]);
    if (!userId && !groupId && !storyId) return () => controller.abort();
    const query = new URLSearchParams(userId ? { userId } : groupId ? { groupId } : { storyId: storyId as string });
    const load = async () => {
      if (loading) { again = true; return; }
      loading = true;
      try {
        const response = await fetch(`/api/live-reading?${query}`, { headers: authHeaders(), signal: controller.signal });
        if (!response.ok) throw new Error('Unavailable');
        const data = await response.json();
        if (!controller.signal.aborted) { setRows(Array.isArray(data) ? data.filter((r: Row) => r && r.user && r.story && r.chapter) : []); setFailed(false); }
      } catch {
        if (!controller.signal.aborted) { setRows([]); setFailed(true); }
      } finally {
        loading = false;
        if (again && !controller.signal.aborted) { again = false; schedule(); }
      }
    };
    const schedule = () => { clearTimeout(timer); timer = setTimeout(load, 300); };
    void load();
    // Onglet ou appli en arriere-plan : pas de requete (laisse la base dormir).
    const interval = setInterval(() => { if (!document.hidden) void load(); }, 15_000);
    const onVisible = () => { if (!document.hidden) schedule(); };
    window.addEventListener('plume:reading-progress', schedule);
    window.addEventListener('online', schedule);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      controller.abort(); clearTimeout(timer); clearInterval(interval);
      window.removeEventListener('plume:reading-progress', schedule);
      window.removeEventListener('online', schedule);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [userId, storyId, groupId]);
  // Dans un club, personne ne lit : une seule ligne discrète au lieu d'un
  // bandeau explicatif qui mangeait le haut de la discussion.
  // Dans le lecteur : rien à montrer tant que personne d'autre ne lit ce livre.
  if (storyId && !userId && !groupId && !rows.length) return null;
  if (groupId && !failed && !rows.length) return <p role="status" className="shrink-0 px-4 py-1.5 text-[11px] text-[#6A2FCF] dark:text-[#B9A2F1] bg-[#F5F2FD] dark:bg-[#1E1814] border-b border-[#ECE7F3] dark:border-[#3A2F27]">📖 {t('live.nobodyReading')}</p>;
  return <section aria-label={embedded ? t('live.sharedProgress') : t('live.title')} className={`shrink-0 p-3 ${groupId ? 'border-b border-[#ECE7F3] dark:border-[#3A2F27]' : 'rounded-xl border border-[#ECE7F3] dark:border-[#3A2F27]'} bg-[#F5F2FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] text-xs space-y-2 max-h-44 overflow-y-auto`}>
    {!embedded && <p className="font-bold">{t('live.title')}</p>}
    {failed ? <p>{t('live.connectionLost')}</p> : !rows.length ?
      <p className="text-[#6A2FCF] dark:text-[#B9A2F1]">{userId && userId !== excludeUserId ? t('live.noCurrentReading') : t('live.noRecentReading')}</p> :
      rows.map(row => {
        const pct = clampPercent(row.progressPercent);
        return <div key={row.userId} className="space-y-1">
          <p><strong>{row.user.username}</strong> · {row.story.title} · {row.chapter.title} · {t('live.percentOfChapter', { percent: formatNumber(pct / 100, { style: 'percent' }) })}</p>
          <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t('live.progressOf', { name: row.user.username })} className="w-full h-2 rounded-full bg-[#EBE4FB] dark:bg-[#3A2F27] overflow-hidden">
            <div className="h-full rounded-full bg-[#7C3AED] transition-[width]" style={{ width: `${pct}%` }} />
          </div>
        </div>;
      })}
  </section>;
}

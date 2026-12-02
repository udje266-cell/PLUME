import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { BarChart3, Check } from 'lucide-react';
import { authHeaders } from '../../utils/auth';
import { formatNumber } from '../../i18n/format';

// Un message de groupe est-il un SONDAGE ? Contenu « [poll] » + JSON {q, o}.
export function parsePollContent(content: string): { q: string; o: string[] } | null {
  if (!content || !content.startsWith('[poll]')) return null;
  try {
    const j = JSON.parse(content.slice(6));
    if (j && typeof j.q === 'string' && Array.isArray(j.o) && j.o.length >= 2) return { q: j.q, o: j.o.map((x: any) => String(x)) };
  } catch { /* ignore */ }
  return null;
}

/** Pourcentages entiers qui totalisent exactement 100 (methode du plus fort reste). */
export function roundedPercents(tallies: number[], total: number): number[] {
  if (total <= 0) return tallies.map(() => 0);
  const raw = tallies.map(t => (t / total) * 100);
  const floors = raw.map(Math.floor);
  let rest = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
  const result = [...floors];
  for (const { i } of order) { if (rest <= 0) break; result[i] += 1; rest -= 1; }
  return result;
}

// Carte de sondage (dans un message de groupe) : question, options avec barres
// de résultat, vote par tap, total. Mise à jour en direct via un event fenêtre.
export default function PollCard({ messageId, question, options }: { messageId: string; question: string; options: string[] }) {
  const { t } = useTranslation('messages');
  const [tallies, setTallies] = useState<number[]>(() => options.map(() => 0));
  const [myVote, setMyVote] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const [pollError, setPollError] = useState('');
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/groups/messages/${messageId}/poll`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled && d) { setTallies(d.tallies || []); setMyVote(d.myVote ?? null); setTotal(d.total || 0); } })
      .catch(() => { if (!cancelled) setPollError(t('poll.resultsUnavailable')); });
    const onUpd = (e: any) => { if (e.detail?.messageId === messageId) { setTallies(e.detail.tallies || []); setTotal(e.detail.total || 0); } };
    window.addEventListener('plume:poll-updated', onUpd as any);
    return () => { cancelled = true; window.removeEventListener('plume:poll-updated', onUpd as any); };
  }, [messageId]);
  const vote = (i: number) => {
    setPollError('');
    fetch(`/api/groups/messages/${messageId}/vote`, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ optionIndex: i }) })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d) => { if (d) { setTallies(d.tallies || []); setMyVote(d.myVote ?? null); setTotal(d.total || 0); } })
      .catch(() => setPollError(t('poll.voteFailed')));
  };
  const percents = roundedPercents(options.map((_, i) => tallies[i] || 0), total);
  return (
    <div className="min-w-[210px] max-w-[280px]">
      <div className="flex items-center gap-1.5 mb-1.5"><BarChart3 className="w-3.5 h-3.5" /><span className="inline-block rounded-md bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3] px-1.5 py-0.5 text-[10px] font-extrabold">{t('poll.badge')}</span></div>
      <p className="font-serif text-sm font-bold tracking-[-0.02em] mb-2 leading-snug">{question}</p>
      <div className="space-y-1.5">
        {options.map((opt, i) => {
          const pct = percents[i] ?? 0;
          const mine = myVote === i;
          return (
            <button key={i} type="button" onClick={(e) => { e.stopPropagation(); vote(i); }}
              className={`w-full text-start relative rounded-full border-[1.5px] overflow-hidden transition min-h-[36px] ${mine ? 'border-current' : 'border-current/30 hover:border-current'}`}>
              <div className="absolute inset-y-0 start-0 bg-current opacity-20" style={{ width: `${pct}%` }} />
              <div className="relative flex items-center justify-between px-3 py-2 text-xs">
                <span className="font-bold flex items-center gap-1 truncate">{mine && <Check className="w-3 h-3 shrink-0" />}{opt}</span>
                <span className="font-bold opacity-80 shrink-0 ms-2">{pct}%</span>
              </div>
            </button>
          );
        })}
      </div>
      {pollError && <p role="alert" className="mt-1.5 text-xs font-bold text-[#B3261E] dark:text-[#FF8A70] bg-white/90 dark:bg-[#14100D]/90 rounded-lg px-2 py-1">{pollError}</p>}
      <p className="plume-hand text-base opacity-80 mt-1.5">{t('poll.votes', { count: formatNumber(total) })}</p>
    </div>
  );
}

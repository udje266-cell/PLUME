/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Moderation cote membre :
 *  - ReportSheet : signaler un commentaire, un message, une histoire ou un
 *    profil (ouvert par l'evenement REPORT_EVENT, partout dans l'appli) ;
 *  - ModerationNotice : message motive de la moderation + contestation ;
 *  - AnnouncementBanner : annonces a toute la communaute.
 */

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Flag, Megaphone, X, ShieldAlert } from 'lucide-react';
import { authHeaders } from '../../utils/auth';
import { showToast } from '../../utils/native';

export const REPORT_EVENT = 'plume:report';
export type ReportTargetType = 'COMMENT' | 'REPLY' | 'MESSAGE' | 'GROUP_MESSAGE' | 'STORY' | 'CHAPTER' | 'USER';

/** Ouvre le formulaire de signalement depuis n'importe ou. */
export function openReport(targetType: ReportTargetType, targetId: string): void {
  window.dispatchEvent(new CustomEvent(REPORT_EVENT, { detail: { targetType, targetId } }));
}

const REASONS = ['harassment', 'hate', 'sexual', 'minors', 'spam', 'violence', 'copyright', 'other'] as const;
const sheet = 'fixed inset-0 z-[2147483000] bg-black/50 flex items-end sm:items-center justify-center p-3';
const panel = 'w-full max-w-md rounded-[24px] bg-[#FAF8FD] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] p-5 space-y-3';

export function ReportSheet() {
  const { t } = useTranslation('misc');
  const [target, setTarget] = useState<{ targetType: ReportTargetType; targetId: string } | null>(null);
  const [reason, setReason] = useState<(typeof REASONS)[number] | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const on = (e: Event) => { setTarget((e as CustomEvent).detail); setReason(null); setDetails(''); };
    window.addEventListener(REPORT_EVENT, on);
    return () => window.removeEventListener(REPORT_EVENT, on);
  }, []);
  if (!target) return null;
  const send = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      const text = `${t(`report.reasons.${reason}`)}${details.trim() ? ` — ${details.trim()}` : ''}`;
      const r = await fetch('/api/reports', { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ ...target, reason: text }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      showToast(t('report.sent'));
      setTarget(null);
    } catch (e) { showToast((e as Error).message); } finally { setBusy(false); }
  };
  return createPortal(
    <div className={sheet} onClick={() => setTarget(null)}>
      <div role="dialog" aria-modal="true" aria-label={t('report.title')} className={panel} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between"><h2 className="font-serif text-xl font-bold flex items-center gap-2"><Flag className="w-5 h-5 text-[#B42318]" aria-hidden />{t('report.title')}</h2>
          <button type="button" onClick={() => setTarget(null)} aria-label={t('report.cancel')} className="w-10 h-10 rounded-full flex items-center justify-center"><X className="w-5 h-5" /></button></div>
        <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{t('report.hint')}</p>
        <div className="grid grid-cols-2 gap-2">{REASONS.map((r) => (
          <button key={r} type="button" onClick={() => setReason(r)} aria-pressed={reason === r} className={`min-h-[44px] rounded-xl border-[1.5px] px-3 text-[13px] font-semibold text-start ${reason === r ? 'border-[#7C3AED] bg-[#EBE4FB] text-[#6A2FCF]' : 'border-[#ECE7F3] dark:border-[#3A2F27]'}`}>{t(`report.reasons.${r}`)}</button>
        ))}</div>
        <textarea value={details} onChange={(e) => setDetails(e.target.value.slice(0, 400))} rows={3} placeholder={t('report.details')} aria-label={t('report.details')} className="w-full rounded-xl border border-[#ECE7F3] dark:border-[#3A2F27] bg-white dark:bg-[#1E1814] px-3 py-2 text-[14px]" />
        <button type="button" disabled={!reason || busy} onClick={send} className="w-full min-h-[48px] rounded-full bg-[#B42318] text-white font-extrabold disabled:opacity-50">{t('report.send')}</button>
      </div>
    </div>,
    document.body,
  );
}

interface MySanction { id: string; type: string; reason: string; expiresAt: string | null; active: boolean; acknowledged: boolean; appeal: { status: string; decisionNote?: string } | null }

export function ModerationNotice({ userId }: { userId: string }) {
  const { t } = useTranslation('misc');
  const [items, setItems] = useState<MySanction[]>([]);
  const [appealFor, setAppealFor] = useState<string | null>(null);
  const [text, setText] = useState('');
  useEffect(() => {
    let alive = true;
    fetch('/api/me/moderation', { headers: authHeaders() }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive && d) setItems(d.sanctions || []); }).catch(() => {});
    return () => { alive = false; };
  }, [userId]);
  const pending = items.find((s) => !s.acknowledged && (s.active || s.type === 'WARNING'));
  if (!pending) return null;
  const ack = () => {
    fetch(`/api/me/moderation/${pending.id}/ack`, { method: 'POST', headers: authHeaders() }).catch(() => {});
    setItems((prev) => prev.map((s) => (s.id === pending.id ? { ...s, acknowledged: true } : s)));
  };
  const appeal = async () => {
    if (!text.trim()) return;
    try {
      const r = await fetch('/api/appeals', { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ sanctionId: pending.id, text }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      showToast(t('moderation.appealSent'));
      setAppealFor(null); setText(''); ack();
    } catch (e) { showToast((e as Error).message); }
  };
  return createPortal(
    <div className={sheet}>
      <div role="alertdialog" aria-modal="true" aria-label={t('moderation.title')} className={panel}>
        <h2 className="font-serif text-xl font-bold flex items-center gap-2"><ShieldAlert className="w-5 h-5 text-[#B42318]" aria-hidden />{t('moderation.title')}</h2>
        <p className="text-[14px] font-bold">{t(`moderation.types.${pending.type}`)}</p>
        <p className="text-[14px] whitespace-pre-wrap">{t('moderation.reason')} : {pending.reason}</p>
        {pending.expiresAt && <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{t('moderation.until', { date: new Date(pending.expiresAt).toLocaleString() })}</p>}
        {appealFor ? (
          <>
            <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 2000))} rows={4} placeholder={t('moderation.appealPlaceholder')} aria-label={t('moderation.appeal')} className="w-full rounded-xl border border-[#ECE7F3] dark:border-[#3A2F27] bg-white dark:bg-[#1E1814] px-3 py-2 text-[14px]" />
            <button type="button" onClick={appeal} className="w-full min-h-[48px] rounded-full bg-[#7C3AED] text-white font-extrabold">{t('moderation.sendAppeal')}</button>
          </>
        ) : (
          <div className="flex gap-2">
            <button type="button" onClick={ack} className="flex-1 min-h-[48px] rounded-full bg-[#7C3AED] text-white font-extrabold">{t('moderation.understood')}</button>
            {pending.type !== 'WARNING' && !pending.appeal && <button type="button" onClick={() => setAppealFor(pending.id)} className="flex-1 min-h-[48px] rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] font-bold">{t('moderation.appeal')}</button>}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

const DISMISSED_KEY = 'plume_dismissed_announcements';

export function AnnouncementBanner() {
  const { t } = useTranslation('misc');
  const [items, setItems] = useState<Array<{ id: string; title: string; body: string }>>([]);
  const [dismissed, setDismissed] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(DISMISSED_KEY) || '[]'); } catch { return []; } });
  useEffect(() => { fetch('/api/announcements').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setItems(d.announcements || []); }).catch(() => {}); }, []);
  const a = items.find((x) => !dismissed.includes(x.id));
  if (!a) return null;
  const close = () => {
    const next = [...dismissed, a.id].slice(-50);
    setDismissed(next);
    try { localStorage.setItem(DISMISSED_KEY, JSON.stringify(next)); } catch { /* stockage indisponible */ }
  };
  return (
    <div role="status" className="mx-4 mt-3 rounded-[18px] border-[1.5px] border-[#D7C9F7] bg-[#F5F2FD] dark:bg-[#221A2E] dark:border-[#3A2F27] p-3 flex gap-3 items-start">
      <Megaphone className="w-5 h-5 shrink-0 text-[#7C3AED] mt-0.5" aria-hidden />
      <div className="flex-1 min-w-0"><p className="text-[14px] font-bold text-[#241A14] dark:text-[#F1E8DA]">{a.title}</p><p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] whitespace-pre-wrap">{a.body}</p></div>
      <button type="button" onClick={close} aria-label={t('moderation.closeAnnouncement')} className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-[#6B5A48]"><X className="w-4 h-4" /></button>
    </div>
  );
}

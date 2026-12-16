/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Centre de moderation (administrateur) : signalements, fiches membres et
 * sanctions graduees, contestations, communaute (annonces, interrupteurs
 * d'urgence, filtre de mots, statistiques anonymes) et journal des actions.
 * Aucune lecture libre des messages prives : seul l'extrait signale apparait.
 */

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Flag, Users, Scale, Megaphone, ScrollText, Search, Check, X } from 'lucide-react';
import { authHeaders } from '../../utils/auth';
import { showToast } from '../../utils/native';
import { formatNumber } from '../../i18n/format';

type Tab = 'reports' | 'members' | 'appeals' | 'community' | 'audit';
const TABS: Array<{ key: Tab; Icon: typeof Flag }> = [
  { key: 'reports', Icon: Flag }, { key: 'members', Icon: Users }, { key: 'appeals', Icon: Scale },
  { key: 'community', Icon: Megaphone }, { key: 'audit', Icon: ScrollText },
];
const SANCTIONS = ['WARNING', 'RESTRICT_DM', 'RESTRICT_COMMENT', 'RESTRICT_PUBLISH', 'SUSPENSION', 'BAN'] as const;

const card = 'rounded-[18px] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-white dark:bg-[#1E1814] p-4';
const btn = 'min-h-[40px] px-3 rounded-full text-[13px] font-bold disabled:opacity-50';
const input = 'w-full rounded-xl border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#14100D] px-3 py-2 text-[14px]';

async function api<T = any>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, body === undefined ? { headers: authHeaders() } : { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
  return d as T;
}

export default function ModerationCenter() {
  const { t } = useTranslation('admin');
  const [tab, setTab] = useState<Tab>('reports');
  return (
    <section aria-labelledby="mod-center" className="space-y-4">
      <h2 id="mod-center" className="font-serif text-[24px] font-bold">{t('mod.title')}</h2>
      <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] -mt-2">{t('mod.subtitle')}</p>
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist">
        {TABS.map(({ key, Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`shrink-0 flex items-center gap-1.5 min-h-[44px] px-4 rounded-full text-[13px] font-bold border-[1.5px] ${tab === key ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : 'border-[#ECE7F3] dark:border-[#3A2F27]'}`}>
            <Icon className="w-4 h-4" aria-hidden />{t(`mod.tabs.${key}`)}
          </button>
        ))}
      </div>
      {tab === 'reports' && <Reports />}
      {tab === 'members' && <Members />}
      {tab === 'appeals' && <Appeals />}
      {tab === 'community' && <Community />}
      {tab === 'audit' && <Audit />}
    </section>
  );
}

function Reports() {
  const { t } = useTranslation('admin');
  const [status, setStatus] = useState<'OPEN' | 'RESOLVED' | 'DISMISSED'>('OPEN');
  const [rows, setRows] = useState<any[] | null>(null);
  const load = useCallback(() => { api(`/api/admin/reports?status=${status}`).then((d) => setRows(d.reports)).catch((e) => showToast(e.message)); }, [status]);
  useEffect(() => { load(); }, [load]);
  const resolve = async (id: string, dismiss: boolean) => {
    const note = window.prompt(t('mod.notePrompt')) || '';
    try { await api(`/api/admin/reports/${id}/resolve`, { dismiss, note }); load(); } catch (e) { showToast((e as Error).message); }
  };
  const removeContent = async (r: any) => {
    const type = r.targetType === 'STORY' ? 'story' : r.targetType === 'COMMENT' ? 'comment' : r.targetType === 'CHAPTER' ? 'music' : null;
    if (!type) return;
    const reason = window.prompt(t('mod.reasonPrompt')) || '';
    if (!reason.trim()) return;
    try { await api(`/api/admin/content/${type}/${r.targetId}/remove`, { reason }); await api(`/api/admin/reports/${r.id}/resolve`, { note: reason }); load(); } catch (e) { showToast((e as Error).message); }
  };
  return (
    <div className="space-y-3">
      <div className="flex gap-2">{(['OPEN', 'RESOLVED', 'DISMISSED'] as const).map((s) => (
        <button key={s} type="button" onClick={() => setStatus(s)} className={`${btn} border ${status === s ? 'bg-[#EBE4FB] border-[#7C3AED] text-[#6A2FCF]' : 'border-[#ECE7F3] dark:border-[#3A2F27]'}`}>{t(`mod.status.${s}`)}</button>
      ))}</div>
      {rows === null ? <p className="text-[13px]">{t('mod.loading')}</p> : rows.length === 0 ? <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{t('mod.noReports')}</p> : rows.map((r) => (
        <article key={r.id} className={card}>
          <p className="text-[12px] font-bold uppercase tracking-wide text-[#7C3AED]">{t(`mod.target.${r.targetType}`)} · {r.target?.username || '—'}</p>
          <p className="mt-1 text-[14px] font-semibold">{r.reason}</p>
          {r.snapshot && <blockquote className="mt-2 rounded-xl bg-[#F5F2FD] dark:bg-[#221A2E] p-3 text-[13px] whitespace-pre-wrap break-words">{r.snapshot}</blockquote>}
          <p className="mt-1 text-[11px] text-[#6B5A48] dark:text-[#B8A992]">{new Date(r.createdAt).toLocaleString()}</p>
          {r.resolution && <p className="mt-1 text-[12px] italic">{r.resolution}</p>}
          {status === 'OPEN' && (
            <div className="mt-3 flex flex-wrap gap-2">
              {(r.targetType === 'STORY' || r.targetType === 'COMMENT' || r.targetType === 'CHAPTER') && <button type="button" onClick={() => removeContent(r)} className={`${btn} bg-[#B42318] text-white`}>{t('mod.removeContent')}</button>}
              <button type="button" onClick={() => resolve(r.id, false)} className={`${btn} bg-[#7C3AED] text-white`}>{t('mod.resolve')}</button>
              <button type="button" onClick={() => resolve(r.id, true)} className={`${btn} border border-[#ECE7F3] dark:border-[#3A2F27]`}>{t('mod.dismiss')}</button>
              {r.target && <MemberLink id={r.target.id} />}
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

let openMember: ((id: string) => void) | null = null;
function MemberLink({ id }: { id: string }) {
  const { t } = useTranslation('admin');
  return <button type="button" onClick={() => openMember?.(id)} className={`${btn} border border-[#7C3AED] text-[#6A2FCF] dark:text-[#B9A2F1]`}>{t('mod.openFile')}</button>;
}

function Members() {
  const { t } = useTranslation('admin');
  const [q, setQ] = useState('');
  const [list, setList] = useState<any[]>([]);
  const [file, setFile] = useState<any | null>(null);
  const search = useCallback(() => { api(`/api/admin/members?q=${encodeURIComponent(q)}`).then((d) => setList(d.members)).catch((e) => showToast(e.message)); }, [q]);
  const open = useCallback((id: string) => { api(`/api/admin/members/${id}`).then(setFile).catch((e) => showToast(e.message)); }, []);
  useEffect(() => { search(); openMember = open; return () => { openMember = null; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sanction = async (type: string) => {
    const reason = window.prompt(t('mod.reasonPrompt')) || '';
    if (!reason.trim()) return;
    let days: number | undefined;
    if (!['WARNING', 'BAN'].includes(type)) days = Number(window.prompt(t('mod.daysPrompt')) || '7') || 7;
    try { await api(`/api/admin/members/${file.member.id}/sanctions`, { type, reason, days }); showToast(t('mod.done')); open(file.member.id); } catch (e) { showToast((e as Error).message); }
  };
  const lift = async (id: string) => { try { await api(`/api/admin/sanctions/${id}/lift`, { reason: window.prompt(t('mod.notePrompt')) || '' }); open(file.member.id); } catch (e) { showToast((e as Error).message); } };
  const reset = async (field: string) => {
    const reason = window.prompt(t('mod.reasonPrompt')) || '';
    if (!reason.trim()) return;
    try { await api(`/api/admin/members/${file.member.id}/reset-profile`, { fields: [field], reason }); showToast(t('mod.done')); open(file.member.id); } catch (e) { showToast((e as Error).message); }
  };
  const addNote = async () => {
    const text = window.prompt(t('mod.notePrompt')) || '';
    if (!text.trim()) return;
    try { await api(`/api/admin/members/${file.member.id}/notes`, { text }); open(file.member.id); } catch (e) { showToast((e as Error).message); }
  };

  if (file) {
    const m = file.member;
    return (
      <div className="space-y-3">
        <button type="button" onClick={() => setFile(null)} className={`${btn} border border-[#ECE7F3] dark:border-[#3A2F27]`}>← {t('mod.back')}</button>
        <div className={card}>
          <p className="font-serif text-xl font-bold">{m.username}</p>
          <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{t('mod.memberSince', { date: new Date(m.createdAt).toLocaleDateString() })} · {t('mod.storiesCount', { n: formatNumber(m.stories) })}{m.isBanned ? ` · ${t('mod.banned')}` : ''}</p>
          {m.bio && <p className="mt-2 text-[13px] whitespace-pre-wrap">{m.bio}</p>}
          <p className="mt-3 text-[12px] font-bold">{t('mod.sanctionsTitle')}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">{SANCTIONS.map((s) => <button key={s} type="button" onClick={() => sanction(s)} className={`${btn} ${s === 'BAN' ? 'bg-[#B42318] text-white' : 'border border-[#ECE7F3] dark:border-[#3A2F27]'}`}>{t(`mod.sanction.${s}`)}</button>)}</div>
          <p className="mt-3 text-[12px] font-bold">{t('mod.resetTitle')}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">{['username', 'avatar', 'banner', 'bio'].map((f) => <button key={f} type="button" onClick={() => reset(f)} className={`${btn} border border-[#ECE7F3] dark:border-[#3A2F27]`}>{t(`mod.reset.${f}`)}</button>)}</div>
        </div>
        <div className={card}>
          <p className="font-bold text-[14px]">{t('mod.historyTitle')}</p>
          {file.sanctions.length === 0 ? <p className="text-[13px] text-[#6B5A48]">{t('mod.none')}</p> : file.sanctions.map((s: any) => (
            <div key={s.id} className="flex items-center justify-between gap-2 py-2 border-t border-[#ECE7F3] dark:border-[#3A2F27] first:border-t-0">
              <span className="text-[13px]"><b>{t(`mod.sanction.${s.type}`)}</b> — {s.reason}<br /><span className="text-[11px] text-[#6B5A48]">{new Date(s.createdAt).toLocaleDateString()}{s.expiresAt ? ` → ${new Date(s.expiresAt).toLocaleDateString()}` : ''}{s.active ? ` · ${t('mod.active')}` : ''}</span></span>
              {s.active && s.type !== 'WARNING' && <button type="button" onClick={() => lift(s.id)} className={`${btn} border border-[#ECE7F3] dark:border-[#3A2F27]`}>{t('mod.lift')}</button>}
            </div>
          ))}
        </div>
        <div className={card}>
          <p className="font-bold text-[14px]">{t('mod.reportsAgainst', { n: file.reports.length })}</p>
          {file.reports.slice(0, 20).map((r: any) => <p key={r.id} className="text-[12px] py-1">{t(`mod.target.${r.targetType}`)} · {r.reason} · {t(`mod.status.${r.status}`)}</p>)}
        </div>
        <div className={card}>
          <div className="flex items-center justify-between"><p className="font-bold text-[14px]">{t('mod.notesTitle')}</p><button type="button" onClick={addNote} className={`${btn} bg-[#7C3AED] text-white`}>{t('mod.addNote')}</button></div>
          {file.notes.map((n: any) => <p key={n.id} className="text-[13px] py-1.5 border-t border-[#ECE7F3] dark:border-[#3A2F27] first:border-t-0">{n.text}<br /><span className="text-[11px] text-[#6B5A48]">{new Date(n.createdAt).toLocaleString()}</span></p>)}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <form onSubmit={(e) => { e.preventDefault(); search(); }} className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('mod.searchPlaceholder')} className={input} aria-label={t('mod.searchPlaceholder')} />
        <button type="submit" className={`${btn} bg-[#7C3AED] text-white flex items-center gap-1`} aria-label={t('mod.search')}><Search className="w-4 h-4" /></button>
      </form>
      {list.map((m) => (
        <button key={m.id} type="button" onClick={() => open(m.id)} className={`${card} w-full text-start flex items-center justify-between`}>
          <span><b>{m.username}</b><span className="block text-[11px] text-[#6B5A48] dark:text-[#B8A992]">{new Date(m.createdAt).toLocaleDateString()}{m.isBanned ? ` · ${t('mod.banned')}` : ''}</span></span>
          <span className="text-[12px] text-[#7C3AED] font-bold">{t('mod.openFile')}</span>
        </button>
      ))}
    </div>
  );
}

function Appeals() {
  const { t } = useTranslation('admin');
  const [rows, setRows] = useState<any[] | null>(null);
  const load = useCallback(() => { api('/api/admin/appeals').then((d) => setRows(d.appeals)).catch((e) => showToast(e.message)); }, []);
  useEffect(() => { load(); }, [load]);
  const decide = async (id: string, accept: boolean) => {
    try { await api(`/api/admin/appeals/${id}/decide`, { accept, note: window.prompt(t('mod.notePrompt')) || '' }); load(); } catch (e) { showToast((e as Error).message); }
  };
  if (rows === null) return <p className="text-[13px]">{t('mod.loading')}</p>;
  if (!rows.length) return <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{t('mod.noAppeals')}</p>;
  return <div className="space-y-3">{rows.map((a) => (
    <article key={a.id} className={card}>
      <p className="text-[12px] font-bold text-[#7C3AED]">{a.username} · {t(`mod.sanction.${a.sanction.type}`)}</p>
      <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{t('mod.sanctionReason')} : {a.sanction.reason}</p>
      <p className="mt-2 text-[14px] whitespace-pre-wrap">{a.text}</p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => decide(a.id, true)} className={`${btn} bg-[#1F7A43] text-white flex items-center gap-1`}><Check className="w-4 h-4" />{t('mod.accept')}</button>
        <button type="button" onClick={() => decide(a.id, false)} className={`${btn} border border-[#ECE7F3] dark:border-[#3A2F27] flex items-center gap-1`}><X className="w-4 h-4" />{t('mod.reject')}</button>
      </div>
    </article>
  ))}</div>;
}

function Community() {
  const { t } = useTranslation('admin');
  const [stats, setStats] = useState<any | null>(null);
  const [settings, setSettings] = useState<{ switches: { signups: boolean; messages: boolean; publishing: boolean }; blockedWords: string[] } | null>(null);
  const [words, setWords] = useState('');
  const [anns, setAnns] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const load = useCallback(() => {
    api('/api/admin/community-stats').then(setStats).catch(() => {});
    api('/api/admin/settings').then((d) => { setSettings(d); setWords(d.blockedWords.join('\n')); }).catch(() => {});
    api('/api/admin/announcements').then((d) => setAnns(d.announcements)).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  const toggle = async (k: 'signups' | 'messages' | 'publishing') => {
    if (!settings) return;
    const next = { ...settings.switches, [k]: !settings.switches[k] };
    try { await api('/api/admin/settings', { switches: next }); setSettings({ ...settings, switches: next }); showToast(t('mod.done')); } catch (e) { showToast((e as Error).message); }
  };
  const saveWords = async () => { try { await api('/api/admin/settings', { blockedWords: words.split('\n') }); showToast(t('mod.done')); } catch (e) { showToast((e as Error).message); } };
  const announce = async () => {
    if (!title.trim() || !body.trim()) return;
    try { await api('/api/admin/announcements', { title, body }); setTitle(''); setBody(''); load(); showToast(t('mod.done')); } catch (e) { showToast((e as Error).message); }
  };
  const closeAnn = async (id: string) => { try { await api(`/api/admin/announcements/${id}/close`, {}); load(); } catch (e) { showToast((e as Error).message); } };
  const STAT_KEYS = ['members', 'newMembers', 'stories', 'comments', 'openReports', 'reports30', 'sanctions30', 'openAppeals'];
  return (
    <div className="space-y-4">
      {stats && <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{STAT_KEYS.map((k) => (
        <div key={k} className={card}><p className="text-[11px] font-bold text-[#6B5A48] dark:text-[#B8A992]">{t(`mod.stats.${k}`)}</p><p className="font-serif text-2xl font-bold">{formatNumber(stats[k] ?? 0)}</p></div>
      ))}</div>}
      {settings && (
        <div className={card}>
          <p className="font-bold text-[14px]">{t('mod.switchesTitle')}</p>
          <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{t('mod.switchesHint')}</p>
          {(['signups', 'messages', 'publishing'] as const).map((k) => (
            <label key={k} className="flex items-center justify-between py-2 text-[14px]">
              <span>{t(`mod.switch.${k}`)}</span>
              <input type="checkbox" role="switch" checked={settings.switches[k]} onChange={() => toggle(k)} className="w-5 h-5 accent-[#7C3AED]" />
            </label>
          ))}
        </div>
      )}
      <div className={card}>
        <p className="font-bold text-[14px]">{t('mod.wordsTitle')}</p>
        <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{t('mod.wordsHint')}</p>
        <textarea value={words} onChange={(e) => setWords(e.target.value)} rows={5} className={`${input} mt-2`} aria-label={t('mod.wordsTitle')} />
        <button type="button" onClick={saveWords} className={`${btn} mt-2 bg-[#7C3AED] text-white`}>{t('mod.save')}</button>
      </div>
      <div className={card}>
        <p className="font-bold text-[14px]">{t('mod.announceTitle')}</p>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('mod.announceTitlePh')} className={`${input} mt-2`} aria-label={t('mod.announceTitlePh')} />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('mod.announceBodyPh')} rows={3} className={`${input} mt-2`} aria-label={t('mod.announceBodyPh')} />
        <button type="button" onClick={announce} className={`${btn} mt-2 bg-[#7C3AED] text-white`}>{t('mod.publish')}</button>
        {anns.map((a) => (
          <div key={a.id} className="flex items-center justify-between gap-2 py-2 border-t border-[#ECE7F3] dark:border-[#3A2F27] mt-2">
            <span className="text-[13px]"><b>{a.title}</b>{a.active ? '' : ` · ${t('mod.closed')}`}</span>
            {a.active && <button type="button" onClick={() => closeAnn(a.id)} className={`${btn} border border-[#ECE7F3] dark:border-[#3A2F27]`}>{t('mod.close')}</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Audit() {
  const { t } = useTranslation('admin');
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { api('/api/admin/audit').then((d) => setRows(d.entries)).catch((e) => showToast(e.message)); }, []);
  if (rows === null) return <p className="text-[13px]">{t('mod.loading')}</p>;
  return (
    <div className={card}>
      <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] mb-2">{t('mod.auditHint')}</p>
      {rows.map((r) => (
        <p key={r.id} className="text-[12px] py-1.5 border-t border-[#ECE7F3] dark:border-[#3A2F27] first:border-t-0">
          <b>{r.action}</b> · {r.targetType} {r.targetId.slice(0, 10)} · {r.admin}{r.reason ? ` · « ${r.reason} »` : ''}<br />
          <span className="text-[11px] text-[#6B5A48] dark:text-[#B8A992]">{new Date(r.createdAt).toLocaleString()}</span>
        </p>
      ))}
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Tableau de bord admin : offrir le pack Premiere aube a un testeur beta.
 * L'admin cherche un compte (ou se choisit lui-meme), confirme, et le serveur
 * offre le pack puis envoie le message de PLUME au destinataire.
 */

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gift, Search } from 'lucide-react';
import { authHeaders } from '../../utils/auth';
import { formatNumber } from '../../i18n/format';
import { showToast } from '../../utils/native';

interface Person { id: string; username: string; avatar: string | null }
interface Recipient extends Person { grantedAt: string }

function Avatar({ p }: { p: Person }) {
  return p.avatar
    ? <img src={p.avatar} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" referrerPolicy="no-referrer" />
    : <span className="w-9 h-9 rounded-full shrink-0 bg-gradient-to-br from-[#F6A86B] to-[#7C3AED] text-white font-serif font-bold flex items-center justify-center">{p.username.charAt(0).toUpperCase()}</span>;
}

export default function DawnPackAdmin({ me }: { me: Person }) {
  const { t, i18n } = useTranslation('admin');
  const [recipients, setRecipients] = useState<Recipient[] | null>(null);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Person[]>([]);
  const [confirm, setConfirm] = useState<Person | null>(null);
  const [sending, setSending] = useState(false);

  const load = () => {
    fetch('/api/admin/dawn-pack', { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { recipients: Recipient[] }) => { setRecipients(d.recipients); setError(false); })
      .catch(() => setError(true));
  };
  useEffect(load, []);

  // Recherche de comptes (petite pause avant d'interroger le serveur).
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setResults([]); return; }
    let alive = true;
    const timer = setTimeout(() => {
      fetch(`/api/search/users?q=${encodeURIComponent(q)}`, { headers: authHeaders() })
        .then((r) => (r.ok ? r.json() : []))
        .then((list: Person[]) => { if (alive) setResults(Array.isArray(list) ? list.slice(0, 8) : []); })
        .catch(() => { if (alive) setResults([]); });
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [query]);

  const has = new Set((recipients || []).map((r) => r.id));
  const offer = async (p: Person) => {
    setSending(true);
    try {
      const r = await fetch('/api/admin/dawn-pack', { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: p.id }) });
      const d = await r.json().catch(() => ({}));
      if (r.status === 409) showToast(t('dawnPack.already', { name: p.username }));
      else if (!r.ok) showToast(t('dawnPack.failed'));
      else showToast(d.messageSent ? t('dawnPack.sent', { name: p.username }) : t('dawnPack.sentNoMessage', { name: p.username }));
      setConfirm(null);
      load();
    } finally {
      setSending(false);
    }
  };
  const fmtDate = (iso: string) => new Date(iso).toLocaleString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });

  const row = (p: Person) => (
    <li key={p.id} className="flex items-center gap-3 py-2.5">
      <Avatar p={p} />
      <span className="min-w-0 flex-1 font-bold truncate">{p.username}{p.id === me.id ? ` · ${t('dawnPack.you')}` : ''}</span>
      {has.has(p.id)
        ? <span className="text-[12px] font-bold text-[#B07A12]">{t('dawnPack.has')}</span>
        : <button type="button" onClick={() => setConfirm(p)} className="min-h-[40px] px-4 rounded-full bg-[#7C3AED] text-white text-[13px] font-bold active:scale-95">{t('dawnPack.offer')}</button>}
    </li>
  );

  return (
    <section aria-labelledby="admin-dawn-pack" className="bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5">
      <h2 id="admin-dawn-pack" className="font-serif text-[22px] font-bold flex items-center gap-2">
        <Gift className="w-5 h-5 text-[#E9B65A]" aria-hidden />
        {t('dawnPack.title')}
        {recipients && <span className="ms-1 rounded-full bg-[#FDF1DC] text-[#9A5B13] text-[13px] font-bold px-2.5 py-0.5">{formatNumber(recipients.length)}</span>}
      </h2>
      <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] mt-1">{t('dawnPack.hint')}</p>

      <label className="mt-3 flex items-center gap-2 rounded-2xl border border-[#ECE7F3] dark:border-[#3A2F27] px-3 min-h-[44px]">
        <Search className="w-4 h-4 text-[#9B78EA]" aria-hidden />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('dawnPack.search')} aria-label={t('dawnPack.search')} className="flex-1 bg-transparent outline-none text-[14px]" />
      </label>
      <ul className="mt-1 divide-y divide-[#ECE7F3] dark:divide-[#3A2F27]">
        {row(me)}
        {results.filter((p) => p.id !== me.id).map(row)}
      </ul>

      {confirm && (
        <div role="dialog" aria-label={t('dawnPack.confirmTitle')} className="mt-3 rounded-2xl bg-[#FDF6EA] dark:bg-[#2A2118] p-4">
          <p className="text-[14px] font-bold">{t('dawnPack.confirm', { name: confirm.username })}</p>
          <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] mt-1">{t('dawnPack.confirmHint')}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={sending} onClick={() => offer(confirm)} className="min-h-[40px] px-4 rounded-full bg-[#7C3AED] text-white text-[13px] font-bold disabled:opacity-60">{t('dawnPack.confirmYes')}</button>
            <button type="button" disabled={sending} onClick={() => setConfirm(null)} className="min-h-[40px] px-4 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] text-[13px] font-bold">{t('dawnPack.cancel')}</button>
          </div>
        </div>
      )}

      <h3 className="mt-5 text-[14px] font-bold">{t('dawnPack.recipients')}</h3>
      {error && <p className="mt-2 text-[14px] text-[#B42318]">{t('dawnPack.error')}</p>}
      {!error && !recipients && <p className="mt-2 text-[14px] text-[#6B5A48] dark:text-[#B8A992]">{t('dawnPack.loading')}</p>}
      {recipients && recipients.length === 0 && <p className="mt-2 text-[14px] text-[#6B5A48] dark:text-[#B8A992]">{t('dawnPack.empty')}</p>}
      {recipients && recipients.length > 0 && (
        <ul className="mt-1 divide-y divide-[#ECE7F3] dark:divide-[#3A2F27]">
          {recipients.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2.5">
              <Avatar p={r} />
              <span className="min-w-0 flex-1 font-bold truncate">{r.username}</span>
              <span className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] shrink-0">{fmtDate(r.grantedAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

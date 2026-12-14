/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * DEFIS du jour et de la semaine (dans le volet lateral). La progression est
 * calculee par le serveur ; la liste se recharge d'elle-meme a minuit et a la
 * fin de la semaine, quand les defis changent. Un indice en bas laisse deviner
 * qu'une boutique secrete existe.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Flame, Target, Sun, CalendarRange, KeyRound, Lock } from 'lucide-react';
import { fetchSecret, SECRET_EVENT, type SecretState } from '../utils/shopSecret';
import { authHeaders } from '../utils/auth';
import { showToast } from '../utils/native';
import { refreshShop } from '../utils/shopStore';
import { setChallengeBadgeFrom } from '../utils/challengeBadge';
import i18n from '../i18n';
import { PlumeCoin } from './shop/PlumeCoin';

interface Challenge { id: string; period: 'day' | 'week'; target: number; reward: number; progress: number; claimed: boolean }
export interface ChallengesState {
  plumes: number; daily: Challenge[]; weekly: Challenge; weeklies?: Challenge[]; dayEndsAt: string; weekEndsAt: string;
  month: { claimed: number; total: number; unlocked: boolean }; streak: number; streakWeeks: number; streakBonus: number;
}

/** Petite marge apres minuit pour que le serveur soit deja sur le nouveau jour. */
const RENEWAL_MARGIN_MS = 1500;
/** setTimeout ne supporte pas plus de ~24,8 jours. */
const MAX_TIMEOUT_MS = 2_000_000_000;

const fmt = (n: number) => n.toLocaleString(i18n.language);

function timeLeft(iso: string, t: (k: string, o?: Record<string, unknown>) => string): string {
  const ms = Math.max(0, new Date(iso).getTime() - Date.now());
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return d > 0 ? t('shop.leftDays', { d, h }) : t('shop.leftHours', { h, m });
}

export default function ChallengesView() {
  const active = true;
  const [tab, setTab] = useState<'day' | 'week' | 'secret'>('day');
  const [secret, setSecret] = useState<SecretState | null>(null);
  const { t } = useTranslation('misc');
  const [state, setState] = useState<ChallengesState | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => fetch('/api/challenges', { headers: authHeaders() })
    .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setState(d); }).catch(() => {}), []);

  useEffect(() => { if (active) load(); }, [active, load]);
  // La pastille du menu suit l'etat affiche (apres chargement ou encaissement).
  useEffect(() => { if (state) setChallengeBadgeFrom(state); }, [state]);
  // Onglet Secret : captures et enregistrements d'ecran bloques (Android),
  // sauf pour l'administrateur.
  const secretOnScreen = tab === 'secret' && !!secret?.unlocked && !secret?.admin;
  useEffect(() => {
    const bridge = (window as unknown as { PlumeSecure?: { setSecure: (on: boolean) => void } }).PlumeSecure;
    if (!bridge) return;
    bridge.setSecure(secretOnScreen);
    return () => bridge.setSecure(false);
  }, [secretOnScreen]);
  // Onglet « Secret » : propre a chaque compte, mis a jour apres le premier acte.
  useEffect(() => {
    const refresh = () => { fetchSecret().then((s) => { if (s) setSecret(s); }); };
    refresh();
    window.addEventListener(SECRET_EVENT, refresh);
    return () => window.removeEventListener(SECRET_EVENT, refresh);
  }, [state?.month.claimed]);

  // Les defis changent a minuit et en fin de semaine : rechargement a cet instant.
  const nextRenewal = state ? Math.min(Date.parse(state.dayEndsAt), Date.parse(state.weekEndsAt)) : 0;
  useEffect(() => {
    if (!active || !nextRenewal) return;
    const wait = Math.max(1000, nextRenewal - Date.now() + RENEWAL_MARGIN_MS);
    const id = window.setTimeout(() => { load(); refreshShop(); }, Math.min(wait, MAX_TIMEOUT_MS));
    return () => window.clearTimeout(id);
  }, [active, nextRenewal, load]);

  const claim = async (c: Challenge) => {
    setBusy(true);
    try {
      const r = await fetch('/api/challenges/claim', { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ id: c.id }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      showToast(d.bonus ? t('shop.claimedBonus', { n: fmt(d.reward), bonus: fmt(d.bonus) }) : t('shop.claimed', { n: fmt(d.reward) }));
      await Promise.all([load(), refreshShop()]);
    } catch (e) {
      showToast((e as Error).message);
    } finally { setBusy(false); }
  };

  const card = (c: Challenge) => {
    const done = c.progress >= c.target;
    return (
      <div key={c.id} className={`rounded-[20px] border-[1.5px] p-4 flex flex-col gap-2.5 ${c.claimed ? 'bg-[#F5F2FD] dark:bg-[#221A2E] border-[#D7C9F7] dark:border-[#3A2F27]' : 'bg-white dark:bg-[#1E1814] border-[#ECE7F3] dark:border-[#3A2F27]'}`}>
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 w-7 h-7 shrink-0 rounded-full border-2 flex items-center justify-center ${c.claimed ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : done ? 'border-[#7C3AED]' : 'border-[#D7C9F7]'}`}>{c.claimed && <Check className="w-4 h-4" aria-hidden />}</span>
          <p className="flex-1 text-[15px] font-semibold leading-snug text-[#241A14] dark:text-[#F1E8DA]">{t(`shop.challenges.${c.id}`, { n: fmt(c.target) })}</p>
        </div>
        <div className="h-2 rounded-full bg-[#EBE4FB] dark:bg-[#2A221C] overflow-hidden"><div className="h-full bg-[#7C3AED] rounded-full transition-[width]" style={{ width: `${(c.progress / c.target) * 100}%` }} /></div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{fmt(c.progress)} / {fmt(c.target)}</span>
          {c.claimed ? (
            <span className="text-[13px] font-bold text-[#7C3AED] dark:text-[#B9A2F1]">{t('shop.done')}</span>
          ) : done ? (
            <button type="button" disabled={busy} onClick={() => claim(c)} className="min-h-[40px] px-3.5 rounded-full bg-[#7C3AED] text-white text-[13px] font-bold flex items-center gap-1 disabled:opacity-60">{t('shop.claim')} +{fmt(c.reward)} <PlumeCoin className="w-4 h-4" /></button>
          ) : (
            <span className="flex items-center gap-1 text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992]">+{fmt(c.reward)} <PlumeCoin className="w-4 h-4" /></span>
          )}
        </div>
      </div>
    );
  };

  const header = (
    <header className="flex items-center gap-3">
      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#9B78EA] to-[#6A2FCF] flex items-center justify-center shadow-[0_4px_16px_rgba(124,58,237,0.25)]">
        <Target className="w-5 h-5 text-white" aria-hidden />
      </div>
      <div className="flex-1">
        <h1 className="font-serif text-2xl font-bold tracking-tight text-[#241A14] dark:text-[#FAF8FD]">{t('shop.challengesTitle')}</h1>
        <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{t('shop.challengesSubtitle')}</p>
      </div>
      {state && <span className="flex items-center gap-1.5 rounded-full border-[1.5px] border-[#D7C9F7] bg-white dark:bg-[#1E1814] ps-1.5 pe-3 py-1 font-extrabold text-[16px] text-[#241A14] dark:text-[#F1E8DA]"><PlumeCoin className="w-6 h-6" />{fmt(state.plumes)}</span>}
    </header>
  );

  if (!state) return <div className="px-4 lg:px-10 py-4 space-y-5 max-w-3xl">{header}<p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992]">{t('shop.loading')}</p></div>;
  const weeklies = state.weeklies || [state.weekly];
  // Onglet Secret : visible une fois deverrouille, et il disparait apres la
  // decouverte de la boutique (sauf pour l'administrateur).
  const showSecret = !!secret?.unlocked && (!secret.found || !!secret.admin);
  const list = tab === 'day' ? state.daily : weeklies;
  const doneCount = list.filter((c) => c.claimed).length;
  return (
    <div className="px-4 lg:px-10 xl:px-16 py-4 space-y-5 animate-fade-in pb-28 max-w-3xl">
      {header}
      <div className={`grid ${showSecret ? 'grid-cols-3' : 'grid-cols-2'} gap-1 bg-[#F5F2FD] dark:bg-[#1E1814] p-1 rounded-full`} role="tablist">
        {(showSecret ? (['day', 'week', 'secret'] as const) : (['day', 'week'] as const)).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-full text-[13px] font-bold transition ${tab === k ? 'bg-white dark:bg-[#14100D] text-[#6A2FCF] dark:text-[#D7C9F7] shadow-sm' : 'text-[#6B5A48] dark:text-[#B8A992]'}`}>
            {k === 'day' ? <Sun className="w-4 h-4" aria-hidden /> : k === 'week' ? <CalendarRange className="w-4 h-4" aria-hidden /> : <KeyRound className="w-4 h-4" aria-hidden />}
            {t(k === 'day' ? 'shop.tabDay' : k === 'week' ? 'shop.tabWeek' : 'shop.secretTab')}
          </button>
        ))}
      </div>
      {tab === 'secret' && showSecret && secret ? (
        <SecretGuard protect={!secret.admin}>
          <SecretFragment title={t('shop.fragment1Title')} body={t('shop.fragment1')} />
          {secret.tapsDone
            ? <SecretFragment title={t('shop.fragment2Title')} body={t('shop.fragment2')} end={t('shop.fragment2End')} />
            : <p className="flex items-center gap-2 rounded-[20px] border-[1.5px] border-dashed border-[#D7C9F7] dark:border-[#3A2F27] p-4 text-[14px] italic text-[#6B5A48] dark:text-[#B8A992]"><Lock className="w-4 h-4 shrink-0" aria-hidden />{t('shop.fragmentLocked')}</p>}
        </SecretGuard>
      ) : (
        <>
      <div className="flex items-center justify-between text-[13px] text-[#6B5A48] dark:text-[#B8A992]">
            <span>{t('shop.renews', { left: timeLeft(tab === 'day' ? state.dayEndsAt : state.weekEndsAt, t) })}</span>
            <span className="font-bold text-[#241A14] dark:text-[#F1E8DA]">{fmt(doneCount)} / {fmt(list.length)}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">{list.map(card)}</div>
          <div className="rounded-[20px] bg-[#F5F2FD] dark:bg-[#221A2E] p-4 space-y-2">
            <p className="text-[14px] font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('shop.month', { claimed: state.month.claimed, total: state.month.total })}</p>
            <div className="relative h-2.5 rounded-full bg-[#D7C9F7] dark:bg-[#3A2F27] overflow-hidden">
              <div className="h-full bg-[#7C3AED] rounded-full" style={{ width: `${Math.min(100, (state.month.claimed / Math.max(1, state.month.total)) * 100)}%` }} />
              <span className="absolute top-0 bottom-0 start-1/2 w-0.5 bg-[#E8B23A]" aria-hidden />
            </div>
            <p className="flex items-center gap-1 text-[12px] font-semibold text-[#6B5A48] dark:text-[#B8A992]"><Flame className="w-4 h-4 text-[#F97316]" aria-hidden />{t('shop.streak', { n: state.streak, weeks: state.streakWeeks, bonus: fmt(state.streakBonus) })}</p>
          </div>
        </>
      )}
      {/* Indice : disparait une fois l'onglet Secret deverrouille. */}
      {secret && !secret.unlocked && <p className="plume-hand text-center text-[19px] leading-snug text-[#7C5CC4] dark:text-[#B9A2F1] px-4 pt-2">{t('shop.legendHint')}</p>}
    </div>
  );
}

/** Fragment de la legende : parchemin sombre, texte en italique. */
function SecretFragment({ title, body, end }: { title: string; body: string; end?: string }) {
  return (
    <article className="rounded-[22px] p-5 bg-gradient-to-b from-[#1F1430] to-[#140C1C] border-[1.5px] border-[#B07A12]/40 shadow-[0_6px_24px_rgba(20,10,40,0.35)] text-[#EDE4FF]">
      <h2 className="font-serif text-[20px] font-bold text-[#E8B23A] mb-3">{title}</h2>
      {body.split('\n\n').map((para, i) => <p key={i} className="font-serif text-[15px] leading-relaxed mb-3 last:mb-0">{para}</p>)}
      {end && <p className="mt-4 font-serif text-[16px] font-bold italic text-[#FFE7A3]">{end}</p>}
    </article>
  );
}

/**
 * Protection des fragments (iPhone / PC, ou aucun blocage systeme n'existe) :
 *  - flou des que l'appli ou l'onglet perd le focus (outil de capture,
 *    enregistreur, changement d'onglet) ; un toucher les revele a nouveau ;
 *  - effacement a la touche Impr ecran, pas de selection ni d'impression ;
 *  - filigrane discret au pseudo du compte (dissuade le partage).
 * Sur Android, l'ecran securise bloque en plus captures et enregistrements.
 */
function SecretGuard({ protect, children }: { protect: boolean; children: React.ReactNode }) {
  const { t } = useTranslation('misc');
  const [veiled, setVeiled] = useState(false);
  const [name] = useState<string>(() => {
    try { return JSON.parse(localStorage.getItem('plume_current_user') || '{}')?.username || ''; } catch { return ''; }
  });
  useEffect(() => {
    if (!protect) return;
    const hide = () => setVeiled(true);
    const onVis = () => { if (document.visibilityState !== 'visible') hide(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || (e.metaKey && e.shiftKey && ['3', '4', '5', 's', 'S'].includes(e.key))) {
        hide();
        try { navigator.clipboard?.writeText(''); } catch { /* sans presse-papiers */ }
      }
    };
    const block = (e: Event) => e.preventDefault();
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('keyup', onKey);
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeprint', hide);
    document.addEventListener('copy', block);
    return () => {
      window.removeEventListener('blur', hide);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeprint', hide);
      document.removeEventListener('copy', block);
    };
  }, [protect]);
  if (!protect) return <div className="space-y-4">{children}</div>;
  return (
    <div className="relative space-y-4 select-none plume-secret-guard [-webkit-touch-callout:none]" onContextMenu={(e) => e.preventDefault()}>
      <div className={veiled ? 'blur-xl pointer-events-none transition' : 'transition'} aria-hidden={veiled}>{children}</div>
      {name && (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]">
          <div className="absolute -inset-1/2 flex flex-wrap content-start gap-x-16 gap-y-20 rotate-[-24deg] opacity-[0.07] text-[22px] font-bold text-white">
            {Array.from({ length: 60 }, (_, i) => <span key={i}>{name}</span>)}
          </div>
        </div>
      )}
      {veiled && (
        <button type="button" onClick={() => setVeiled(false)} className="absolute inset-0 flex items-center justify-center rounded-[22px] bg-[#140C1C]/40 text-white font-bold text-[15px]">
          {t('shop.secretTapToReveal')}
        </button>
      )}
    </div>
  );
}

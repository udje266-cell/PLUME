/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Guide d'utilisation dans l'appli : une surcouche plein ecran, ouverte par
 * l'evenement GUIDE_EVENT (menu lateral, Parametres › Aide, page de connexion).
 * Chaque partie se deplie au toucher. Les raccourcis (ouvrir les Defis, les
 * Parametres…) ne s'affichent qu'aux membres connectes.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronDown, BookOpenText, Bug, ArrowRight } from 'lucide-react';
import { useAndroidBack } from '../../utils/backButton';
import { emitMenuEvent, MENU_EVENTS, useMenuContext } from '../lateralMenu/menuBridge';
import { BUG_REPORT_EVENT } from '../support/BugReportSheet';
import {
  GUIDE_BUG_LABEL, GUIDE_CLOSE_LABEL, GUIDE_FAQ, GUIDE_FAQ_TITLE, GUIDE_HELP_TEXT, GUIDE_HELP_TITLE, GUIDE_INTRO,
  GUIDE_SECTIONS, GUIDE_TITLE, splitBold, type GuideAction, type GuideBlock,
} from '../../content/userGuide';

export const GUIDE_EVENT = 'plume:open-guide';

/** Ouvre le guide (optionnellement sur une partie precise). */
export function openUserGuide(sectionId?: string): void {
  window.dispatchEvent(new CustomEvent(GUIDE_EVENT, sectionId ? { detail: { section: sectionId } } : undefined));
}

function Rich({ text }: { text: string }) {
  return <>{splitBold(text).map((p, i) => (p.bold ? <strong key={i} className="font-bold">{p.text}</strong> : <span key={i}>{p.text}</span>))}</>;
}

function Block({ block }: { block: GuideBlock }) {
  switch (block.kind) {
    case 'h':
      return <h4 className="mt-4 mb-1 font-serif text-[16px] font-bold text-[#241A14] dark:text-[#F1E8DA]">{block.text}</h4>;
    case 'p':
      return <p className="my-2"><Rich text={block.text} /></p>;
    case 'steps':
      return (
        <ol className="my-2 space-y-2">
          {block.items.map((it, i) => (
            <li key={i} className="flex gap-3">
              <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#7C3AED] text-[12px] font-bold text-white dark:bg-[#B9A2F1] dark:text-[#14100D]">{i + 1}</span>
              <span><Rich text={it} /></span>
            </li>
          ))}
        </ol>
      );
    case 'list':
      return (
        <ul className="my-2 space-y-1.5">
          {block.items.map((it, i) => (
            <li key={i} className="flex gap-2"><span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C3AED] dark:bg-[#B9A2F1]" /><span><Rich text={it} /></span></li>
          ))}
        </ul>
      );
    case 'tip':
      return <p className="my-3 rounded-2xl bg-[#F5F2FD] px-4 py-3 dark:bg-[#1E1814]" data-kind="tip"><Rich text={block.text} /></p>;
    case 'note':
      return <p className="my-3 rounded-2xl border border-[#F4D9B5] bg-[#FFF7ED] px-4 py-3 dark:border-[#5A4024] dark:bg-[#2A1F14]" data-kind="note"><Rich text={block.text} /></p>;
    default:
      return null;
  }
}

function runAction(a: GuideAction, close: () => void): void {
  close();
  if (a.kind === 'settings') emitMenuEvent(MENU_EVENTS.openSettings, { section: a.section });
  else if (a.kind === 'tab') emitMenuEvent(MENU_EVENTS.navigate, { tab: a.tab });
  else window.dispatchEvent(new Event(BUG_REPORT_EVENT));
}

interface BodyProps {
  openId: string | null;
  onToggle: (id: string) => void;
  loggedIn: boolean;
  onAction: (a: GuideAction) => void;
}

/** Contenu du guide, sans la surcouche (teste a part). */
export function GuideBody({ openId, onToggle, loggedIn, onAction }: BodyProps) {
  const card = 'rounded-3xl border border-[#ECE7F3] bg-white dark:border-[#3A2F27] dark:bg-[#1A1511]';
  const section = (id: string, title: string, summary: string, n: number | null, body: ReactNode) => {
    const open = openId === id;
    return (
      <div key={id} className={card} data-guide-section={id}>
        <button type="button" onClick={() => onToggle(id)} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3.5 text-start">
          {n !== null && <span aria-hidden className="font-serif text-[22px] font-extrabold text-[#7C3AED] dark:text-[#B9A2F1] w-7 shrink-0">{n}</span>}
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-bold leading-tight text-[#241A14] dark:text-[#F1E8DA]">{title}</span>
            <span className="block text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{summary}</span>
          </span>
          <ChevronDown aria-hidden className={`h-5 w-5 shrink-0 text-[#6B5A48] transition-transform dark:text-[#B8A992] ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && <div className="px-4 pb-4 text-[15px] leading-relaxed text-[#3A2E25] dark:text-[#E4D9C8]">{body}</div>}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <p className="px-1 text-[15px] leading-relaxed text-[#3A2E25] dark:text-[#E4D9C8]">{GUIDE_INTRO}</p>
      {GUIDE_SECTIONS.map((s, i) => section(s.id, s.title, s.summary, i + 1, (
        <>
          {s.blocks.map((b, j) => <Block key={j} block={b} />)}
          {loggedIn && s.actions && s.actions.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {s.actions.map((a) => (
                <button key={a.label} type="button" onClick={() => onAction(a)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#7C3AED] px-4 text-[14px] font-bold text-white dark:bg-[#B9A2F1] dark:text-[#14100D]">
                  {a.label}<ArrowRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
                </button>
              ))}
            </div>
          )}
        </>
      )))}
      {section('faq', GUIDE_FAQ_TITLE, `${GUIDE_FAQ.length} réponses rapides`, null, (
        <dl className="space-y-3">
          {GUIDE_FAQ.map((f) => (
            <div key={f.q}>
              <dt className="font-bold text-[#7C3AED] dark:text-[#B9A2F1]">{f.q}</dt>
              <dd className="mt-0.5"><Rich text={f.a} /></dd>
            </div>
          ))}
        </dl>
      ))}
      <div className={`${card} px-4 py-4 text-[15px] leading-relaxed text-[#3A2E25] dark:text-[#E4D9C8]`}>
        <p className="mb-2 font-serif text-[16px] font-bold text-[#241A14] dark:text-[#F1E8DA]">{GUIDE_HELP_TITLE}</p>
        <p><Rich text={GUIDE_HELP_TEXT} /></p>
        {loggedIn && (
          <button type="button" onClick={() => onAction({ kind: 'bug', label: GUIDE_BUG_LABEL })} className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#ECE7F3] px-4 text-[14px] font-bold text-[#241A14] dark:border-[#3A2F27] dark:text-[#F1E8DA]">
            <Bug aria-hidden className="h-4 w-4" />{GUIDE_BUG_LABEL}
          </button>
        )}
      </div>
    </div>
  );
}

export default function UserGuide() {
  const [open, setOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const loggedIn = !!useMenuContext().user;

  useEffect(() => {
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<{ section?: string } | undefined>).detail?.section ?? null;
      setOpenId(id);
      setOpen(true);
    };
    window.addEventListener(GUIDE_EVENT, onOpen);
    return () => window.removeEventListener(GUIDE_EVENT, onOpen);
  }, []);

  // Retour Android et Echap : ferment le guide (pas l'ecran derriere).
  useAndroidBack(() => { if (!open) return false; setOpen(false); return true; });
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  const close = () => setOpen(false);

  return createPortal(
    <div className="fixed inset-0 z-[2147482600] flex justify-center bg-black/60" role="dialog" aria-modal="true" aria-label={GUIDE_TITLE} onClick={close}>
      <div className="flex h-full w-full max-w-xl flex-col bg-[#FAF8FD] dark:bg-[#14100D]" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-[#ECE7F3] px-4 py-3 dark:border-[#3A2F27]">
          <BookOpenText aria-hidden className="h-6 w-6 text-[#7C3AED] dark:text-[#B9A2F1]" />
          <h2 className="flex-1 font-serif text-[20px] font-extrabold text-[#241A14] dark:text-[#F1E8DA]">{GUIDE_TITLE}</h2>
          <button type="button" onClick={close} aria-label={GUIDE_CLOSE_LABEL} className="flex h-11 w-11 items-center justify-center rounded-full text-[#5C4F44] hover:bg-[#F5F2FD] dark:text-[#B8A992] dark:hover:bg-[#1E1814]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
          <GuideBody openId={openId} onToggle={(id) => setOpenId((cur) => (cur === id ? null : id))} loggedIn={loggedIn} onAction={(a) => runAction(a, close)} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

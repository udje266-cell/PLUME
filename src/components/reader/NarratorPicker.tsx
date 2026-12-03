/**
 * Choix du narrateur : liste de cartes (prenom, genre, timbre, extrait, coche)
 * reutilisee dans la feuille du lecteur et dans les reglages.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Check, Lock, Pause, Play, Smartphone, Sparkles, X } from 'lucide-react';
import type { ReaderTheme } from '../../utils/readerPrefs';
import { NARRATORS, narratorSampleUrl, type PremiumVoiceChoice } from '../../utils/premiumVoice';

interface ListProps {
  T: ReaderTheme;
  value: PremiumVoiceChoice;
  onChange: (v: PremiumVoiceChoice) => void;
  /** Langue du livre (ou de l'interface) : choisit l'extrait fr ou en. */
  sampleLang: string;
  /**
   * CADENAS (voix serveur desactivees) : narrateurs premium visibles mais
   * grises, non selectionnables, sans extrait ; « Automatique » retire.
   */
  locked?: boolean;
}

/** Un seul extrait a la fois ; coupe a la fermeture. */
function useSamplePlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const stop = () => {
    const a = audioRef.current;
    audioRef.current = null;
    if (a) { a.onended = null; a.onerror = null; a.pause(); }
    setPlaying(null);
  };
  useEffect(() => stop, []);
  const toggle = (id: string, url: string) => {
    if (playing === id) { stop(); return; }
    stop();
    setFailed(null);
    const a = new Audio(url);
    audioRef.current = a;
    const fail = () => { if (audioRef.current === a) { stop(); setFailed(id); } };
    a.onended = () => { if (audioRef.current === a) stop(); };
    a.onerror = fail;
    setPlaying(id);
    a.play().catch(fail);
  };
  return { playing, failed, toggle, stop };
}

function ChoiceCard({ T, selected, onSelect, title, meta, desc, icon, action, disabled = false }: {
  T: ReaderTheme; selected: boolean; onSelect: () => void; title: string; meta?: string; desc: string;
  icon: React.ReactNode; action?: React.ReactNode; disabled?: boolean;
}) {
  const { t } = useTranslation('reader');
  return (
    <div
      className={`flex items-center gap-3 rounded-[18px] p-3 transition ${disabled ? 'opacity-50' : ''}`}
      style={{ background: selected ? `${T.accent}22` : T.surface, border: `1.5px solid ${selected ? T.accent : T.line}` }}
      data-locked={disabled || undefined}
    >
      <button type="button" role="radio" aria-checked={selected} aria-disabled={disabled || undefined} disabled={disabled} onClick={disabled ? undefined : onSelect} className={`flex-1 min-w-0 flex items-center gap-3 text-start min-h-[48px] ${disabled ? 'cursor-not-allowed' : ''}`}>
        <span className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 font-serif text-[18px] font-bold" style={{ background: T.bg, color: T.accent, border: `1px solid ${T.line}` }}>{icon}</span>
        <span className="flex-1 min-w-0">
          <span className="flex items-baseline gap-2 flex-wrap">
            <span className="font-serif text-[17px] font-bold tracking-[-0.02em]">{title}</span>
            {meta && <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: T.muted }}>{meta}</span>}
          </span>
          <span className="block text-[12px] leading-snug" style={{ color: T.muted }}>{desc}</span>
        </span>
        <span
          className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
          style={{ background: selected ? T.accent : 'transparent', border: `1.5px solid ${selected ? T.accent : T.line}` }}
          aria-hidden="true"
        >
          {selected && <Check className="w-3.5 h-3.5" style={{ color: T.bg }} />}
        </span>
        {selected && <span className="sr-only">{t('narrator.selected')}</span>}
      </button>
      {action}
    </div>
  );
}

export function NarratorList({ T, value, onChange, sampleLang, locked = false }: ListProps) {
  const { t } = useTranslation('reader');
  const sample = useSamplePlayer();
  return (
    <div className="flex flex-col gap-2" role="radiogroup" aria-label={t('narrator.title')} data-testid="narrator-list">
      {!locked && <ChoiceCard T={T} selected={value === 'auto'} onSelect={() => onChange('auto')} title={t('narrator.autoName')} desc={t('narrator.autoDesc')} icon={<Sparkles className="w-5 h-5" />} />}
      {NARRATORS.map((n) => {
        if (locked) {
          return (
            <ChoiceCard
              key={n.id}
              T={T}
              disabled
              selected={false}
              onSelect={() => undefined}
              title={n.name}
              meta={t(n.gender === 'female' ? 'narrator.female' : 'narrator.male')}
              desc={t('narrator.comingSoon')}
              icon={n.name.charAt(0)}
              action={(
                <span className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ color: T.muted, border: `1px solid ${T.line}` }} title={t('narrator.comingSoon')} data-testid={`narrator-lock-${n.id}`}>
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span className="sr-only">{t('narrator.comingSoon')}</span>
                </span>
              )}
            />
          );
        }
        const on = sample.playing === n.id;
        return (
          <ChoiceCard
            key={n.id}
            T={T}
            selected={value === n.id}
            onSelect={() => onChange(n.id)}
            title={n.name}
            meta={t(n.gender === 'female' ? 'narrator.female' : 'narrator.male')}
            desc={sample.failed === n.id ? t('narrator.sampleError') : t(`narrator.desc.${n.id}`)}
            icon={n.name.charAt(0)}
            action={(
              <button
                type="button"
                onClick={() => sample.toggle(n.id, narratorSampleUrl(n, sampleLang))}
                aria-label={`${on ? t('narrator.stopSample') : t('narrator.listen')} — ${n.name}`}
                title={on ? t('narrator.stopSample') : t('narrator.listen')}
                className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 text-[#241A14] transition active:translate-y-px"
                style={{ background: '#9B78EA' }}
              >
                {on ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ms-0.5" />}
              </button>
            )}
          />
        );
      })}
      <ChoiceCard T={T} selected={value === 'standard'} onSelect={() => { sample.stop(); onChange('standard'); }} title={t('narrator.standardName')} desc={t('narrator.standardDesc')} icon={<Smartphone className="w-5 h-5" />} />
      <p className="text-[11px] mt-1" style={{ color: T.muted }}>{t(locked ? 'narrator.lockedNote' : 'narrator.langNote')}</p>
    </div>
  );
}

interface SheetProps extends ListProps {
  open: boolean;
  onClose: () => void;
}

export function NarratorSheet({ open, onClose, ...list }: SheetProps) {
  const { t } = useTranslation('reader');
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); previous?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  const { T } = list;
  return createPortal(
    <div className="fixed inset-0 z-[2147483100] flex items-end justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-[#241A14]/50" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="narrator-sheet-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl rounded-t-[28px] animate-slide-up outline-none flex flex-col"
        style={{ background: T.bg, color: T.fg, border: `1px solid ${T.line}`, borderBottom: 'none', maxHeight: '86vh', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto mt-3 mb-1 w-12 h-1.5 rounded-full" style={{ background: T.fg, opacity: 0.35 }} />
        <div className="flex items-center gap-3 px-5 pt-2 pb-3">
          <div className="flex-1">
            <h3 id="narrator-sheet-title" className="font-serif text-[24px] font-bold tracking-[-0.03em] leading-none">{t('narrator.title')}</h3>
            <p className="plume-hand text-[18px] mt-1 -rotate-1" style={{ color: T.muted }}>{t('narrator.subtitle')}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('common:close')} className="w-11 h-11 flex items-center justify-center rounded-full" style={{ color: T.fg, border: `1px solid ${T.line}` }}><X className="w-5 h-5" /></button>
        </div>
        <div className="overflow-y-auto px-5 pb-6" style={{ overscrollBehavior: 'contain' }}>
          <NarratorList {...list} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

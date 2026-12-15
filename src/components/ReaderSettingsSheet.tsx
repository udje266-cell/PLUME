import React, { useEffect, useRef } from 'react';
import { useShop } from '../utils/shopStore';
import type { PremiumVoiceChoice } from '../utils/premiumVoice';
import { NarratorList } from './reader/NarratorPicker';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '../i18n/format';
import { X, RotateCcw, Check, Headphones, Volume2, Film, Sun, Coffee, Play, Pause, Maximize2, Lock } from 'lucide-react';
import {
  ReaderPrefs, ReaderTheme, THEME_ORDER, READER_FONTS, resolveTheme, PREMIUM_READER_THEMES, themeBackground } from '../utils/readerPrefs';

type Soundscape = 'none' | 'rain' | 'forest' | 'fireplace' | 'library' | 'ocean' | 'breeze';

interface Props {
  open: boolean;
  onClose: () => void;
  prefs: ReaderPrefs;
  setPrefs: (patch: Partial<ReaderPrefs>) => void;
  onReset: () => void;
  theme: ReaderTheme;
  // Défilement automatique
  autoScrolling: boolean;
  onToggleAutoScroll: () => void;
  // Fonctions existantes de PLUME
  soundscape: Soundscape;
  setSoundscape: (s: Soundscape) => void;
  soundVolume: number;
  setSoundVolume: (v: number) => void;
  spatialAudioOn: boolean;
  setSpatialAudioOn: (v: boolean) => void;
  cinema: boolean;
  setCinema: (v: boolean) => void;
  audiobookEnabled: boolean;
  setAudiobookEnabled: (v: boolean) => void;
  speechRate: number;
  setSpeechRate: (v: number) => void;
  voiceGender: 'female' | 'male';
  setVoiceGender: (v: 'female' | 'male') => void;
  premiumVoice: PremiumVoiceChoice;
  setPremiumVoice: (v: PremiumVoiceChoice) => void;
  /** Cadenas sur les narrateurs premium (voix serveur desactivees). */
  voicesLocked?: boolean;
  /** Langue des extraits de narrateur (livre ou interface). */
  sampleLang: string;
  onImmersive: () => void;
}

const SOUNDS: { id: Soundscape; emoji: string }[] = [
  { id: 'none', emoji: '' }, { id: 'rain', emoji: '🌧️' }, { id: 'forest', emoji: '🌲' },
  { id: 'fireplace', emoji: '🔥' }, { id: 'library', emoji: '🏛️' }, { id: 'ocean', emoji: '🌊' },
  { id: 'breeze', emoji: '🍃' },
];

const SPEECH_RATES = [0.75, 1, 1.25, 1.5, 2];

const chipStyle = (T: ReaderTheme, active: boolean): React.CSSProperties => ({
  background: active ? T.accent : T.surface,
  color: active ? T.bg : T.fg,
  border: `1px solid ${active ? T.accent : T.line}`,
});

function Section({ T, title, value, children }: { T: ReaderTheme; title: string; value?: string; children: React.ReactNode }) {
  return (
    <section className="py-5" style={{ borderTop: `1px solid ${T.line}` }}>
      <div className="flex items-baseline justify-between mb-3">
        <h4 className="font-serif text-[17px] font-bold tracking-[-0.02em]">{title}</h4>
        {value && <span className="plume-hand text-[18px] -rotate-1" style={{ color: T.accent }}>{value}</span>}
      </div>
      {children}
    </section>
  );
}

function Seg<V extends string>({ T, options, value, onChange }: { T: ReaderTheme; options: [V, string][]; value: V; onChange: (v: V) => void }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
      {options.map(([v, label]) => (
        <button key={v} type="button" onClick={() => onChange(v)} className="min-h-[44px] px-2 rounded-full text-[13px] font-bold transition active:translate-y-px" style={chipStyle(T, value === v)}>{label}</button>
      ))}
    </div>
  );
}

function Toggle({ T, on, onClick, icon, label, hint }: { T: ReaderTheme; on: boolean; onClick: () => void; icon: React.ReactNode; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} className="w-full flex items-center gap-3 py-2.5 text-start">
      <span className="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0" style={{ background: T.surface, color: T.accent, border: `1px solid ${T.line}` }}>{icon}</span>
      <span className="flex-1 min-w-0"><span className="block text-[14px] font-bold">{label}</span>{hint && <span className="block text-[11px]" style={{ color: T.muted }}>{hint}</span>}</span>
      <span className="w-12 h-7 rounded-full relative transition shrink-0" style={{ background: on ? T.accent : T.surface, border: `1px solid ${T.line}` }}>
        <span className="absolute top-[2px] w-5 h-5 rounded-full transition-all" style={{ insetInlineStart: on ? 22 : 2, background: on ? T.bg : T.fg }} />
      </span>
    </button>
  );
}

export default function ReaderSettingsSheet(p: Props) {
  const { t } = useTranslation('reader');
  const shop = useShop();
  const { open, onClose } = p;
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    // Focus dans la feuille a l'ouverture, restitue a la fermeture.
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => { previous?.focus?.(); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!p.open) return null;
  const T = p.theme;
  const { prefs } = p;
  const chip = (active: boolean) => chipStyle(T, active);
  return createPortal(
    <div className="fixed inset-0 z-[2147483100] flex items-end justify-center" onClick={p.onClose}>
      <div className="absolute inset-0 bg-[#241A14]/50" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reader-settings-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl rounded-t-[28px] animate-slide-up outline-none"
        style={{ background: T.bg, color: T.fg, borderTop: `1px solid ${T.line}`, borderLeft: `1px solid ${T.line}`, borderRight: `1px solid ${T.line}`, borderBottom: 'none', boxShadow: '0 -8px 30px rgba(36,26,20,0.08)', maxHeight: '86vh', display: 'flex', flexDirection: 'column', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto mt-3 mb-1 w-12 h-1.5 rounded-full" style={{ background: T.fg, opacity: 0.35 }} />
        <div className="flex items-center gap-3 px-5 pt-2 pb-3">
          <div className="flex-1">
            <h3 id="reader-settings-title" className="font-serif text-[26px] font-bold tracking-[-0.03em] leading-none">{t('settings.title')}</h3>
            <p className="plume-hand text-[18px] mt-1 -rotate-1" style={{ color: T.muted }}>{t('settings.live')}</p>
          </div>
          <button type="button" onClick={p.onReset} className="flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-full text-[13px] font-bold" style={{ background: T.surface, color: T.fg, border: `1px solid ${T.line}` }}>
            <RotateCcw className="w-3.5 h-3.5" /> {t('settings.reset')}
          </button>
          <button type="button" onClick={p.onClose} aria-label={t('common:close')} className="w-11 h-11 flex items-center justify-center rounded-full" style={{ color: T.fg, border: `1px solid ${T.line}` }}><X className="w-5 h-5" /></button>
        </div>

        <div className="overflow-y-auto px-5 pb-6" style={{ overscrollBehavior: 'contain' }}>
          {/* Taille */}
          <Section T={T} title={t('settings.fontSize')} value={`${formatNumber(prefs.fontSize)} px`}>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => p.setPrefs({ fontSize: Math.max(14, prefs.fontSize - 1) })} aria-label={t('settings.fontSmaller')} className="w-11 h-11 rounded-full font-serif text-sm font-bold" style={{ background: T.surface, border: `1px solid ${T.line}` }}>A</button>
              <input type="range" min={14} max={32} value={prefs.fontSize} onChange={(e) => p.setPrefs({ fontSize: Number(e.target.value) })} className="flex-1" style={{ accentColor: T.accent }} />
              <button type="button" onClick={() => p.setPrefs({ fontSize: Math.min(32, prefs.fontSize + 1) })} aria-label={t('settings.fontLarger')} className="w-11 h-11 rounded-full font-serif text-xl font-bold" style={{ background: T.surface, border: `1px solid ${T.line}` }}>A</button>
            </div>
          </Section>

          {/* Thème */}
          <Section T={T} title={t('settings.theme')} value={t(`settings.themes.${prefs.theme}`)}>
            <div className="grid grid-cols-4 gap-2.5">
              {THEME_ORDER.map((k) => {
                const th = resolveTheme(k);
                const on = prefs.theme === k;
                // Theme de la boutique : utilisable seulement s'il est achete.
                const premiumItem = PREMIUM_READER_THEMES[k];
                const locked = !!premiumItem && !(shop?.owned || []).includes(premiumItem);
                // Les themes offerts (Marchand, Premiere aube) restent invisibles tant qu'ils ne sont pas obtenus.
                if ((k === 'merchant' || k === 'dawn') && locked) return null;
                return (
                  <button key={k} type="button" disabled={locked} title={locked ? t('settings.themeInShop') : undefined} onClick={() => p.setPrefs({ theme: k })} className={`flex flex-col items-center gap-1.5 ${locked ? 'opacity-50' : ''}`}>
                    <span className="relative w-full aspect-[4/3] rounded-[16px] transition flex items-end justify-between px-2.5 pb-2" style={{ background: themeBackground(th), color: th.fg, border: `1px solid ${on ? T.accent : th.line}`, boxShadow: on ? `0 0 0 2px ${T.accent}` : 'none' }}>
                      <span className="font-serif text-[17px] font-bold">Aa</span>
                      <span className="flex flex-col gap-1 items-end"><i className="block h-[2px] w-5 rounded" style={{ background: th.accent }} /><i className="block h-[2px] w-6 rounded" style={{ background: th.muted }} /><i className="block h-[2px] w-6 rounded" style={{ background: th.muted }} /></span>
                      {locked && <span className="absolute top-1.5 start-1.5 w-5 h-5 rounded-full bg-black/50 text-white flex items-center justify-center"><Lock className="w-3 h-3" /></span>}
                      {on && <span className="absolute top-1.5 end-1.5 w-5 h-5 rounded-full flex items-center justify-center" style={{ background: T.accent }}><Check className="w-3 h-3" style={{ color: T.bg }} /></span>}
                    </span>
                    <span className="text-[12px] font-bold" style={{ color: on ? T.fg : T.muted }}>{t(`settings.themes.${k}`)}</span>
                  </button>
                );
              })}
            </div>
          </Section>

          {/* Police */}
          <Section T={T} title={t('settings.font')} value={READER_FONTS.find((f) => f.key === prefs.font)?.label}>
            <div className="grid grid-cols-3 gap-2">
              {READER_FONTS.map((f) => {
                const on = prefs.font === f.key;
                return (
                  <button key={f.key} type="button" onClick={() => p.setPrefs({ font: f.key })} className="rounded-[16px] py-3 px-2 flex flex-col items-center gap-1 transition" style={{ background: on ? `${T.accent}22` : T.surface, border: `1.5px solid ${on ? T.fg : T.line}`, boxShadow: on ? `0 0 0 2px ${T.accent}` : 'none' }}>
                    <span style={{ fontFamily: f.css, fontSize: 22, lineHeight: 1.1 }}>Aa</span>
                    <span className="text-[11px] font-semibold truncate max-w-full" style={{ color: on ? T.fg : T.muted }}>{f.label}</span>
                  </button>
                );
              })}
            </div>
          </Section>

          {/* Mise en page */}
          <Section T={T} title={t('settings.layout')}>
            <div className="flex items-center justify-between mb-2"><span className="text-[12px]" style={{ color: T.muted }}>{t('settings.lineHeight')}</span><span className="text-[12px] font-bold">{formatNumber(prefs.lineHeight, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span></div>
            <input type="range" min={1.3} max={2.4} step={0.1} value={prefs.lineHeight} onChange={(e) => p.setPrefs({ lineHeight: Number(e.target.value) })} className="w-full mb-4" style={{ accentColor: T.accent }} />
            <p className="text-[12px] mb-2" style={{ color: T.muted }}>{t('settings.align')}</p>
            <Seg T={T} options={[['left', t('settings.alignLeft')], ['justify', t('settings.alignJustify')]]} value={prefs.align} onChange={(v) => p.setPrefs({ align: v })} />
            <p className="text-[12px] mt-4 mb-2" style={{ color: T.muted }}>{t('settings.margins')}</p>
            <Seg T={T} options={[['narrow', t('settings.marginsNarrow')], ['normal', t('settings.marginsNormal')], ['wide', t('settings.marginsWide')]]} value={prefs.margins} onChange={(v) => p.setPrefs({ margins: v })} />
            <p className="text-[12px] mt-4 mb-2" style={{ color: T.muted }}>{t('settings.paraSpacing')}</p>
            <Seg T={T} options={[['compact', t('settings.spacingCompact')], ['normal', t('settings.spacingNormal')], ['airy', t('settings.spacingAiry')]]} value={prefs.paraSpacing} onChange={(v) => p.setPrefs({ paraSpacing: v })} />
          </Section>

          {/* Défilement automatique */}
          <Section T={T} title={t('header.autoScroll')} value={t('settings.wpm', { count: formatNumber(prefs.autoScrollWpm) })}>
            <input type="range" min={100} max={600} step={10} value={prefs.autoScrollWpm} onChange={(e) => p.setPrefs({ autoScrollWpm: Number(e.target.value) })} className="w-full mb-3" style={{ accentColor: T.accent }} />
            <p className="text-[12px] mb-2" style={{ color: T.muted }}>{t('settings.atChapterEnd')}</p>
            <Seg T={T} options={[['next', t('end.nextChapter')], ['stop', t('settings.stop')]]} value={prefs.autoScrollEnd} onChange={(v) => p.setPrefs({ autoScrollEnd: v })} />
            <button type="button" onClick={() => { p.onToggleAutoScroll(); p.onClose(); }} className="mt-4 w-full min-h-[48px] rounded-full text-[14px] font-extrabold flex items-center justify-center gap-2 text-[#241A14] active:translate-x-[2px] active:translate-y-[2px] transition" style={{ background: T.accent, border: `1px solid ${T.line}`, boxShadow: `3px 3px 0 ${T.fg}` }}>
              {p.autoScrolling ? <><Pause className="w-4 h-4" /> {t('settings.stopScroll')}</> : <><Play className="w-4 h-4" /> {t('settings.startScroll')}</>}
            </button>
          </Section>

          {/* Confort de lecture */}
          <Section T={T} title={t('settings.comfort')}>
            <div className="flex items-center justify-between mb-1"><span className="text-[12px] flex items-center gap-1.5" style={{ color: T.muted }}><Sun className="w-3.5 h-3.5" /> {t('settings.blueFilter')}</span><span className="text-[12px] font-bold">{formatNumber(prefs.warmth / 0.45, { style: 'percent' })}</span></div>
            <input type="range" min={0} max={0.45} step={0.05} value={prefs.warmth} onChange={(e) => p.setPrefs({ warmth: Number(e.target.value) })} className="w-full mb-2" style={{ accentColor: T.accent }} />
            <Toggle T={T} on={prefs.keepAwake} onClick={() => p.setPrefs({ keepAwake: !prefs.keepAwake })} icon={<Coffee className="w-4 h-4" />} label={t('settings.keepAwake')} hint={t('settings.keepAwakeHint')} />
            <Toggle T={T} on={p.cinema} onClick={() => p.setCinema(!p.cinema)} icon={<Film className="w-4 h-4" />} label={t('settings.cinema')} hint={t('settings.cinemaHint')} />
            <Toggle T={T} on={false} onClick={p.onImmersive} icon={<Maximize2 className="w-4 h-4" />} label={t('settings.immersive')} hint={t('settings.immersiveHint')} />
          </Section>

          {/* Narrateur : toujours visible, independant de l'interrupteur « livre audio ». */}
          <Section T={T} title={t('narrator.title')}>
            <NarratorList T={T} value={p.premiumVoice} locked={p.voicesLocked} onChange={p.setPremiumVoice} sampleLang={p.sampleLang} />
          </Section>

          {/* Audio */}
          <Section T={T} title={t('settings.audioSection')}>
            <Toggle T={T} on={p.audiobookEnabled} onClick={() => p.setAudiobookEnabled(!p.audiobookEnabled)} icon={<Headphones className="w-4 h-4" />} label={t('audio.audiobook')} hint={t('settings.audiobookHint')} />
            {p.audiobookEnabled && (
              <div className="mt-1 mb-3"><Seg T={T} options={SPEECH_RATES.map((r) => [String(r), `${formatNumber(r)}×`] as [string, string])} value={String(p.speechRate) as any} onChange={(v) => p.setSpeechRate(Number(v))} />
                <p className="text-[12px] font-bold mt-3 mb-2" style={{ color: T.muted }}>{t('settings.voiceGender')}</p>
                <Seg T={T} options={[['female', t('settings.voiceFemale')], ['male', t('settings.voiceMale')]]} value={p.voiceGender} onChange={p.setVoiceGender} />
              </div>
            )}
            <p className="text-[12px] mt-2 mb-2 flex items-center gap-1.5" style={{ color: T.muted }}><Volume2 className="w-3.5 h-3.5" /> {t('settings.soundscape')}</p>
            <div className="grid grid-cols-4 gap-2">
              {SOUNDS.map((s) => (
                <button key={s.id} type="button" onClick={() => p.setSoundscape(s.id)} className="min-h-[44px] rounded-full text-[12px] font-bold" style={chip(p.soundscape === s.id)}>{s.emoji ? `${s.emoji} ` : ''}{t(`settings.sounds.${s.id}`)}</button>
              ))}
            </div>
            {p.soundscape !== 'none' && (
              <>
                <input type="range" min={0} max={1} step={0.05} value={p.soundVolume} onChange={(e) => p.setSoundVolume(Number(e.target.value))} className="w-full mt-3" style={{ accentColor: T.accent }} />
                <Toggle T={T} on={p.spatialAudioOn} onClick={() => p.setSpatialAudioOn(!p.spatialAudioOn)} icon={<Headphones className="w-4 h-4" />} label={t('settings.spatial')} hint={t('settings.spatialHint')} />
              </>
            )}
          </Section>

          <p className="plume-hand text-[18px] text-center pt-4 -rotate-1" style={{ color: T.muted }}>{t('settings.localNote')}</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}

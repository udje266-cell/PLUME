/**
 * Écran plein « Paramètres » façon réglages iOS/Android :
 * liste de sections → sous-pages avec retour, recherche dans les réglages.
 * Échap et le retour physique Android (événement `plume-back`) remontent
 * d'un niveau (sous-page → liste → fermeture).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft, ChevronRight, Search, X, User as UserIcon, UserCircle2, Lock, Bell, BookOpen,
  PenTool, Palette, Globe, Database, LifeBuoy, FileText, ShieldCheck, Info, Award,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { User } from '../../types';
import { NATIVE_LANGUAGE_NAMES, getCurrentLanguage } from '../../i18n';
import type { LegacySettingsCtx, SettingsSectionId, ThemeMode } from './types';
import AccountSection from './AccountSection';
import PublicProfileSection from './PublicProfileSection';
import PrivacySection from './PrivacySection';
import SecuritySection from './SecuritySection';
import NotificationsSection from './NotificationsSection';
import ReadingSection from './ReadingSection';
import WritingSection from './WritingSection';
import AppearanceSection from './AppearanceSection';
import LanguageSection from './LanguageSection';
import DataSection from './DataSection';
import HelpSection from './HelpSection';
import TermsSection from './TermsSection';
import PrivacyPolicySection from './PrivacyPolicySection';
import AboutSection from './AboutSection';
import RewardsSection from './RewardsSection';

interface SectionDef {
  id: SettingsSectionId;
  icon: React.ComponentType<{ className?: string }>;
  group: SettingsGroup;
  authorOnly?: boolean;
}

/** Section traduite : titre, description et mots-clés de recherche (namespace « settings »). */
interface ResolvedSection extends SectionDef {
  title: string;
  desc: string;
  keywords: string;
}

type SettingsGroup = 'account' | 'preferences' | 'support';

const SECTIONS: SectionDef[] = [
  { id: 'account', icon: UserIcon, group: 'account' },
  { id: 'public-profile', icon: UserCircle2, group: 'account' },
  { id: 'privacy', icon: Lock, group: 'account' },
  { id: 'rewards', icon: Award, group: 'preferences' },
  { id: 'notifications', icon: Bell, group: 'preferences' },
  { id: 'reading', icon: BookOpen, group: 'preferences' },
  { id: 'write', icon: PenTool, group: 'preferences', authorOnly: true },
  { id: 'appearance', icon: Palette, group: 'preferences' },
  { id: 'language', icon: Globe, group: 'preferences' },
  { id: 'data', icon: Database, group: 'account' },
  { id: 'help', icon: LifeBuoy, group: 'support' },
  { id: 'terms', icon: FileText, group: 'support' },
  { id: 'privacy-policy', icon: ShieldCheck, group: 'support' },
  { id: 'about', icon: Info, group: 'support' },
];

const GROUPS: SettingsGroup[] = ['account', 'preferences', 'support'];

const normalize = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface SettingsViewProps {
  currentUser: User;
  ctx: LegacySettingsCtx;
  initialSection?: SettingsSectionId | null;
  themeMode: ThemeMode;
  onSetThemeMode?: (mode: ThemeMode) => void;
  onClose: () => void;
  statusToast?: string | null;
  onDismissToast?: () => void;
}

export default function SettingsView({
  currentUser, ctx, initialSection = null, themeMode, onSetThemeMode, onClose, statusToast, onDismissToast,
}: SettingsViewProps) {
  const { t } = useTranslation('settings');
  const [section, setSection] = useState<SettingsSectionId | null>(initialSection);
  const [query, setQuery] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const isAuthor = currentUser.role !== 'Lecteur';

  useEffect(() => { setSection(initialSection); }, [initialSection]);
  useEffect(() => { scrollRef.current?.scrollTo(0, 0); }, [section]);

  // Échap / retour Android : remonte d'un niveau.
  const sectionRef = useRef(section);
  sectionRef.current = section;
  useEffect(() => {
    const goBack = (): void => {
      if (sectionRef.current) setSection(null);
      else onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); goBack(); } };
    const onBack = (e: Event) => { e.preventDefault(); goBack(); };
    document.addEventListener('keydown', onKey);
    window.addEventListener('plume-back', onBack);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('plume-back', onBack);
    };
  }, [onClose]);

  // Bloque le défilement de la page sous l'écran plein.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const lang = getCurrentLanguage();
  const resolved = useMemo<ResolvedSection[]>(() => SECTIONS.map((s) => ({
    ...s,
    title: t(`sections.${s.id}.title`),
    desc: s.id === 'language' ? NATIVE_LANGUAGE_NAMES[lang] : t(`sections.${s.id}.desc`),
    keywords: t(`sections.${s.id}.keywords`),
  })), [t, lang]);
  const visible = useMemo(() => resolved.filter((s) => !s.authorOnly || isAuthor), [resolved, isAuthor]);
  const results = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return null;
    return visible.filter((s) => normalize(`${s.title} ${s.desc} ${s.keywords}`).includes(q));
  }, [query, visible]);

  const current = section ? resolved.find((s) => s.id === section) : null;
  const open = (id: SettingsSectionId) => { setSection(id); setQuery(''); };

  const renderSection = (id: SettingsSectionId): React.ReactNode => {
    switch (id) {
      case 'account': return <AccountSection ctx={ctx} />;
      case 'public-profile': return <PublicProfileSection currentUser={currentUser} onOpenSection={open} onClose={onClose} />;
      case 'privacy': return <><PrivacySection ctx={ctx} /><SecuritySection ctx={ctx} /></>;
      case 'rewards': return <RewardsSection ctx={ctx} />;
      case 'notifications': return <NotificationsSection ctx={ctx} />;
      case 'reading': return <ReadingSection ctx={ctx} />;
      case 'write': return <WritingSection ctx={ctx} />;
      case 'appearance': return <AppearanceSection mode={themeMode} onChange={onSetThemeMode} />;
      case 'language': return <LanguageSection />;
      case 'data': return <DataSection ctx={ctx} />;
      case 'help': return <HelpSection ctx={ctx} />;
      case 'terms': return <TermsSection />;
      case 'privacy-policy': return <PrivacyPolicySection />;
      case 'about': return <AboutSection onOpenSection={open} />;
      default: return null;
    }
  };

  const Row = ({ s }: { s: ResolvedSection }) => {
    const Icon = s.icon;
    return (
      <li>
        <button
          type="button"
          id={`settings-item-${s.id}`}
          onClick={() => open(s.id)}
          className="w-full min-h-[56px] flex items-center gap-3 px-4 py-3 text-start hover:bg-[#F5F2FD] dark:hover:bg-[#2A221C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7C3AED] transition"
        >
          <span className="w-9 h-9 shrink-0 rounded-full bg-[#EBE4FB] dark:bg-[#2A221C] text-[#7C3AED] dark:text-[#B9A2F1] flex items-center justify-center">
            <Icon className="w-[18px] h-[18px]" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold text-[#241A14] dark:text-[#F1E8DA]">{s.title}</span>
            <span className="block text-[12.5px] text-[#6B5A48] dark:text-[#B8A992] leading-snug">{s.desc}</span>
          </span>
          <ChevronRight className="w-4 h-4 shrink-0 text-[#9A8F86] rtl:rotate-180" aria-hidden="true" />
        </button>
      </li>
    );
  };

  const List = ({ items }: { items: ResolvedSection[] }) => (
    <ul className="rounded-[18px] bg-white dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] divide-y divide-[#ECE7F3] dark:divide-[#3A2F27] overflow-hidden">
      {items.map((s) => <Row key={s.id} s={s} />)}
    </ul>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={current ? current.title : t('title')}
      className="fixed inset-0 z-[60] flex flex-col bg-[#FAF8FD] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] font-sans animate-fade-in"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <header className="shrink-0 flex items-center gap-2 px-2 sm:px-4 h-14 border-b border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FAF8FD]/95 dark:bg-[#14100D]/95 backdrop-blur">
        <button
          type="button"
          onClick={() => (section ? setSection(null) : onClose())}
          aria-label={section ? t('backToSettings') : t('closeSettings')}
          className="w-11 h-11 flex items-center justify-center rounded-full text-[#7C3AED] dark:text-[#B9A2F1] hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
        >
          <ChevronLeft className="w-6 h-6 rtl:rotate-180" />
        </button>
        <h2 className="flex-1 min-w-0 truncate font-serif text-xl font-semibold text-[#241A14] dark:text-[#F1E8DA]">
          {current ? current.title : t('title')}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('closeSettings')}
          className="w-11 h-11 flex items-center justify-center rounded-full text-[#6B5A48] dark:text-[#B8A992] hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      {statusToast && (
        <div role="status" className="mx-4 mt-3 px-4 py-2 rounded-full bg-[#EBE4FB] dark:bg-[#2A221C] text-[#241A14] dark:text-[#F1E8DA] text-sm font-semibold flex items-center justify-between gap-2">
          <span>{statusToast}</span>
          {onDismissToast && (
            <button type="button" onClick={onDismissToast} aria-label={t('common:dismiss')} className="w-8 h-8 flex items-center justify-center"><X className="w-4 h-4" /></button>
          )}
        </div>
      )}

      <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain">
        <div className="max-w-2xl mx-auto px-4 py-4 pb-16">
          {!section ? (
            <>
              <label className="relative block mb-5">
                <span className="sr-only">{t('searchLabel')}</span>
                <Search className="w-4 h-4 absolute start-4 top-1/2 -translate-y-1/2 text-[#9A8F86]" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('searchPlaceholder')}
                  className="w-full min-h-[44px] rounded-full bg-[#F3EFF9] dark:bg-[#1E1814] border border-transparent focus:border-[#B9A2F1] ps-11 pe-4 text-[15px] text-[#241A14] dark:text-[#F1E8DA] placeholder:text-[#9A8F86] outline-none"
                />
              </label>

              {results ? (
                results.length ? <List items={results} /> : (
                  <p className="text-center text-sm text-[#6B5A48] dark:text-[#B8A992] py-10">{t('noResults', { query })}</p>
                )
              ) : (
                GROUPS.map((g) => (
                  <section key={g} className="mb-6" aria-label={t(`groups.${g}`)}>
                    <h3 className="px-2 mb-2 font-serif text-[17px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1]">{t(`groups.${g}`)}</h3>
                    <List items={visible.filter((s) => s.group === g)} />
                  </section>
                ))
              )}
            </>
          ) : (
            <div className="settings-page space-y-5 [&_button]:min-h-[44px]">
              {renderSection(section)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

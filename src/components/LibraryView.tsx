import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bookmark, BookOpen, Check, ChevronRight, FolderHeart, Grid2X2, List, MoreHorizontal, Play, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import type { Story, User } from '../types';
import { authHeaders } from '../utils/auth';
import { getBookProgress, getSavedBookProgress, saveBookProgress } from '../utils/readingProgress';
import { EMPTY_LIBRARY, libraryProgress, libraryStatus, newLibraryChapters, normalizeSearch, sortLibraryBooks, type LibrarySnapshot, type LibrarySort, type ReaderCollection, type ReadingStatus } from '../utils/library';
import { optimizedImage } from '../utils/imageUrl';
import { generateCoverDataUri } from '../utils/coverImage';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '../i18n/format';

interface Props {
  currentUser: User; stories: Story[]; favorites: string[];
  currentlyReading: string[]; readLater: string[]; completedStories: string[];
  onSelectStory: (story: Story) => void; onDiscover: () => void;
  onToggleFavorite: (id: string) => void; onSetStatus: (id: string, status: ReadingStatus) => void;
}
const STATUSES: ReadingStatus[] = ['currently', 'later', 'completed'];
const percentText = (value: number) => formatNumber(Math.round(value) / 100, { style: 'percent' });
const dateNumber = (value: string) => new Date(value).getTime() || 0;
const readStored = <T,>(key: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; } };

export default function LibraryView({ currentUser, stories, favorites, currentlyReading, readLater, completedStories, onSelectStory, onDiscover, onToggleFavorite, onSetStatus }: Props) {
  const { t } = useTranslation('library');
  const label = (status: ReadingStatus) => t(`status.${status}`);
  const cacheKey = `plume_library_${currentUser.id}`;
  const optionsKey = `plume_library_options_${currentUser.id}`;
  const [snapshot, setSnapshot] = useState<LibrarySnapshot>(() => readStored(cacheKey, EMPTY_LIBRARY));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<ReadingStatus | 'all'>('currently');
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const [view, setView] = useState<'grid' | 'list'>(() => readStored(optionsKey, { view: 'grid' }).view === 'list' ? 'list' : 'grid');
  const [sort, setSort] = useState<LibrarySort>(() => readStored<{ sort: LibrarySort }>(optionsKey, { sort: 'recent' }).sort);
  const [overrides, setOverrides] = useState<Record<string, ReadingStatus>>({});
  const [, updateProgress] = useState(0);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [fanned, setFanned] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ id?: string; name: string } | null>(null);
  const [bookQuery, setBookQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Livre à ajouter automatiquement à la collection créée depuis son menu.
  const [pendingBookId, setPendingBookId] = useState<string | null>(null);
  const gridRef = useRef<HTMLElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/api/me/library', { headers: authHeaders(), signal });
      if (!response.ok) throw new Error(t('errors.syncUnavailable'));
      const data: LibrarySnapshot = await response.json();
      if (signal?.aborted) return;
      setSnapshot(data); setError('');
      setOverrides(previous => Object.fromEntries(Object.entries(previous).filter(([id, status]) => !data.entries.some(entry => entry.storyId === id && entry.list === status))));
      try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch { /* quota */ }
    } catch (failure: any) {
      if (!signal?.aborted) setError(failure instanceof TypeError ? t('errors.offlineLibrary') : failure.message || t('errors.syncFailed'));
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [cacheKey, t]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => { void load(controller.signal); }, 300); };
    void load(controller.signal);
    // Pas d'interrogation quand l'onglet est masqué ; rattrapage au retour.
    const interval = setInterval(() => { if (!document.hidden) refresh(); }, 20_000);
    const onVisible = () => { if (!document.hidden) refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('plume:reading-progress', refresh);
    window.addEventListener('online', refresh);
    return () => { controller.abort(); clearTimeout(timer); clearInterval(interval); window.removeEventListener('plume:reading-progress', refresh); window.removeEventListener('online', refresh); document.removeEventListener('visibilitychange', onVisible); };
  }, [load]);
  useEffect(() => {
    const refresh = () => updateProgress(value => value + 1);
    const storage = (event: StorageEvent) => { if (!event.key || event.key === `plume_book_progress_${currentUser.id}`) refresh(); };
    window.addEventListener('plume:book-progress', refresh); window.addEventListener('storage', storage);
    return () => { window.removeEventListener('plume:book-progress', refresh); window.removeEventListener('storage', storage); };
  }, [currentUser.id]);
  useEffect(() => { try { localStorage.setItem(optionsKey, JSON.stringify({ view, sort })); } catch { /* unavailable */ } }, [view, sort, optionsKey]);
  // busy lu via une ref : l'effet ne se relance (et ne restaure le focus)
  // qu'à l'ouverture / fermeture de la boîte de dialogue.
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const dialogOpen = !!dialog;
  useEffect(() => {
    if (!dialogOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busyRef.current) setDialog(null);
      if (event.key === 'Tab') {
        const nodes = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)');
        if (!nodes?.length) return;
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus(); };
  }, [dialogOpen]);

  const published = stories.filter(story => story.status === 'Publié' && !story.isFlagged);
  const saved = getSavedBookProgress(currentUser.id);
  const ids = new Set([...currentlyReading, ...readLater, ...completedStories, ...favorites, ...Object.keys(saved),
    ...snapshot.entries.map(row => row.storyId), ...snapshot.favorites.map(row => row.storyId),
    ...snapshot.history.map(row => row.storyId), ...snapshot.progress.map(row => row.storyId),
    ...snapshot.collections.flatMap(collection => collection.books.map(book => book.storyId))]);
  const books = published.filter(story => ids.has(story.id)).map(story => {
    const remote = snapshot.progress.find(row => row.storyId === story.id);
    const progress = libraryProgress(story, getBookProgress(currentUser.id, story.id), remote);
    const history = snapshot.history.find(row => row.storyId === story.id);
    const dates = [...snapshot.entries.filter(row => row.storyId === story.id).map(row => row.createdAt),
      ...snapshot.favorites.filter(row => row.storyId === story.id).map(row => row.createdAt),
      ...snapshot.collections.flatMap(collection => collection.books.filter(book => book.storyId === story.id).map(book => book.addedAt)), history?.addedAt].filter(Boolean) as string[];
    const addedAt = dates.sort((a, b) => dateNumber(a) - dateNumber(b))[0] || progress.updatedAt;
    const remoteLists = snapshot.entries.filter(entry => entry.storyId === story.id);
    const lists = remoteLists.length ? {
      currently: remoteLists.filter(entry => entry.list === 'currently').map(entry => entry.storyId),
      later: remoteLists.filter(entry => entry.list === 'later').map(entry => entry.storyId),
      completed: remoteLists.filter(entry => entry.list === 'completed').map(entry => entry.storyId),
    } : { currently: currentlyReading, later: readLater, completed: completedStories };
    const status = overrides[story.id] || libraryStatus(story.id, progress.percent || (history ? .001 : 0), lists);
    const lastVisit = [history?.lastOpenedAt, progress.updatedAt, addedAt].filter(Boolean).sort((a, b) => dateNumber(b!) - dateNumber(a!))[0] || '';
    const news = newLibraryChapters(story, lastVisit, snapshot.reads.filter(row => row.storyId === story.id).map(row => row.chapterId));
    return { story, progress, status, addedAt, lastVisit, news };
  });
  const counts = { currently: books.filter(book => book.status === 'currently').length, later: books.filter(book => book.status === 'later').length, completed: books.filter(book => book.status === 'completed').length };
  const resume = books.filter(book => book.status === 'currently' && book.progress.percent < 100).sort((a, b) => dateNumber(b.lastVisit) - dateNumber(a.lastVisit))[0];
  const favoriteBooks = books.filter(book => favorites.includes(book.story.id));
  const selectedCollection = snapshot.collections.find(collection => collection.id === collectionId);
  const matching = books.filter(book => (tab === 'all' || book.status === tab) &&
    (!collectionId || (collectionId === 'favorites' ? favorites.includes(book.story.id) : selectedCollection?.books.some(row => row.storyId === book.story.id))) &&
    normalizeSearch(`${book.story.title} ${book.story.authorName}`).includes(normalizeSearch(query.trim())));
  const visible = sortLibraryBooks(matching, sort);
  const cover = (story: Story, width = 360) => optimizedImage(story.cover, width) || generateCoverDataUri(story.title);
  const fallback = (story: Story) => (event: React.SyntheticEvent<HTMLImageElement>) => { if (!event.currentTarget.dataset.fallback) { event.currentTarget.dataset.fallback = '1'; event.currentTarget.src = generateCoverDataUri(story.title); } };
  const openCollection = (id: string) => { setCollectionId(collectionId === id ? null : id); setTab('all'); };
  const setStatus = (id: string, status: ReadingStatus) => { setOverrides(previous => ({ ...previous, [id]: status })); onSetStatus(id, status); setMenuId(null); };
  const continueBook = (book: typeof books[number]) => {
    if (book.progress.source === 'server') {
      const remote = snapshot.progress.find(row => row.storyId === book.story.id)!;
      const fraction = Math.max(0, Math.min(1, remote.progressPercent / 100));
      // On garde l'horodatage serveur : la copie locale ne doit pas devenir « plus récente ».
      saveBookProgress(currentUser.id, book.story.id, { chapterIndex: book.progress.chapterIndex, scrollRatio: fraction, paragraphIndex: book.progress.paragraphIndex, percent: book.progress.percent, updatedAt: remote.lastReadAt });
    }
    onSelectStory(book.story);
  };
  const request = async (method: string, path: string, body?: unknown) => {
    let response: Response;
    try { response = await fetch(path, { method, headers: authHeaders({ 'Content-Type': 'application/json' }), ...(body ? { body: JSON.stringify(body) } : {}) }); }
    catch { throw new Error(t('errors.offlineRetry')); }
    if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || t('errors.saveFailed')); }
    return response.status === 204 ? null : response.json();
  };
  const openEditor = (collection?: ReaderCollection, bookId: string | null = null) => { setPendingBookId(bookId); setDialog({ id: collection?.id, name: collection?.name || '' }); setBookQuery(''); setDialogError(''); setConfirmDelete(false); };
  const saveCollection = async (event: React.FormEvent) => {
    event.preventDefault(); if (!dialog || busy) return;
    setBusy(true); setDialogError('');
    try {
      const collection = await request(dialog.id ? 'PATCH' : 'POST', `/api/me/collections${dialog.id ? `/${encodeURIComponent(dialog.id)}` : ''}`, { name: dialog.name.trim() });
      // Collection créée : on passe tout de suite en mode édition, pour qu'un
      // nouvel envoi après un échec de l'ajout du livre ne crée pas de doublon.
      if (!dialog.id && collection?.id) setDialog({ id: collection.id, name: collection.name });
      await load();
      if (!dialog.id && pendingBookId && collection?.id) {
        await request('PUT', `/api/me/collections/${encodeURIComponent(collection.id)}/books/${encodeURIComponent(pendingBookId)}`);
        setPendingBookId(null);
        await load();
      }
      if (dialog.id) setDialog(null); else setDialog({ id: collection.id, name: collection.name });
    } catch (failure: any) { setDialogError(failure.message); } finally { setBusy(false); }
  };
  const changeMembership = async (storyId: string, active: boolean) => {
    if (!dialog?.id || busy) return;
    const previous = snapshot;
    setSnapshot(state => ({ ...state, collections: state.collections.map(collection => collection.id !== dialog.id ? collection : {
      ...collection, books: active ? [...collection.books.filter(book => book.storyId !== storyId), { storyId, addedAt: new Date().toISOString() }] : collection.books.filter(book => book.storyId !== storyId),
    }) }));
    setBusy(true); setDialogError('');
    try { await request(active ? 'PUT' : 'DELETE', `/api/me/collections/${encodeURIComponent(dialog.id)}/books/${encodeURIComponent(storyId)}`); await load(); }
    catch (failure: any) { setSnapshot(previous); setDialogError(failure.message); } finally { setBusy(false); }
  };
  const removeCollection = async () => {
    if (!dialog?.id || busy) return; setBusy(true);
    try { await request('DELETE', `/api/me/collections/${encodeURIComponent(dialog.id)}`); if (collectionId === dialog.id) setCollectionId(null); setDialog(null); await load(); }
    catch (failure: any) { setDialogError(failure.message); } finally { setBusy(false); }
  };
  const progressBar = (value: number, title: string) => <div className="mt-2 flex items-center gap-2"><div role="progressbar" aria-label={t('progressOf', { title })} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} className="h-2 min-w-0 flex-1 overflow-hidden rounded-full border border-[#ECE7F3]/70 bg-white dark:border-[#3A2F27] dark:bg-[#14100D]"><div className="h-full rounded-full bg-[#EBE4FB] transition-[width] motion-reduce:transition-none" style={{ width: `${value}%` }} /></div><span className="shrink-0 text-[11px] font-bold tabular-nums text-[#6B5A48] dark:text-[#B8A992]">{percentText(value)}</span></div>;
  const collectionCard = (id: string, name: string, items: Story[], index: number) => {
    const expanded = fanned === id || collectionId === id;
    return <div key={id} className="relative min-w-0">
      <button onClick={() => openCollection(id)} onPointerEnter={event => { if (event.pointerType !== 'touch') setFanned(id); }} onPointerLeave={() => setFanned(null)} onPointerDown={() => setFanned(id)} onPointerUp={() => setFanned(null)} aria-pressed={collectionId === id} className={`w-full overflow-hidden rounded-[20px] border-[1.5px] px-2 pb-3 pt-3 text-center outline-offset-2 transition ${index % 2 ? 'bg-[#EBE4FB] dark:bg-[#2A2140]' : 'bg-[#F3EFF9] dark:bg-[#1E1814]'} ${collectionId === id ? 'border-[#7C3AED] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:border-[#B9A2F1] dark:shadow-[0_2px_12px_rgba(124,58,237,0.08)]' : 'border-[#ECE7F3]/80 dark:border-[#3A2F27]'}`}>
        <div className="relative mx-auto h-[82px] max-w-[175px]" aria-hidden="true">
          {items.slice(0, 5).map((story, position, array) => {
            const offset = position - (array.length - 1) / 2;
            return <img key={story.id} src={cover(story, 160)} alt="" draggable={false} onError={fallback(story)} className="absolute bottom-0 left-1/2 h-[72px] w-[49px] rounded-[5px] shadow-[0_3px_10px_rgba(36,26,20,.15)] transition-transform duration-300 motion-reduce:transition-none" style={{ zIndex: 10 - Math.abs(offset), transform: `translateX(calc(-50% + ${offset * (expanded ? 27 : 20)}px)) rotate(${offset * (expanded ? 13 : 4)}deg) translateY(${Math.abs(offset) * (expanded ? 4 : 2)}px)` }} />;
          })}
          {!items.length && <FolderHeart className="absolute left-1/2 top-5 h-11 w-11 -translate-x-1/2 text-[#8A7A68]" />}
        </div>
        <h3 className="mt-2 line-clamp-1 font-serif text-[16px] font-bold tracking-[-0.02em]">{name}</h3><p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992]">{t('collections.bookCount', { count: formatNumber(items.length) })}</p>
      </button>
      {id !== 'favorites' && <button aria-label={t('collections.edit', { name })} onClick={() => openEditor(snapshot.collections.find(collection => collection.id === id))} className="absolute end-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full border border-[#ECE7F3]/60 bg-white text-[#241A14] dark:border-[#3A2F27] dark:bg-[#14100D] dark:text-[#F1E8DA]"><MoreHorizontal className="h-4 w-4" /></button>}
    </div>;
  };
  const pill = (active: boolean) => active ? 'bg-[#7C3AED] text-[#FBF7EF] dark:bg-[#B9A2F1] dark:text-[#14100D]' : 'bg-[#F3EFF9] text-[#241A14] dark:bg-[#1E1814] dark:text-[#F1E8DA]';

  return <div className="mx-auto w-full max-w-6xl px-4 pb-9 pt-2 text-start text-[#241A14] dark:text-[#F1E8DA] sm:px-7 lg:px-10 lg:pt-7">
    <header>
            <h1 className="font-serif text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1]">{t('header.title')}</h1>
      <p className="mt-1.5 text-[14px] text-[#6B5A48] dark:text-[#B8A992] sm:text-base">{t('header.subtitle')}</p>
      <div className="relative mt-4"><Search className="pointer-events-none absolute start-3.5 top-3.5 h-5 w-5 text-[#8A7A68]" /><input type="search" aria-label={t('search.aria')} placeholder={t('search.placeholder')} value={query} onChange={event => setQuery(event.target.value)} className="h-12 w-full rounded-full border-0 bg-[#F3EFF9] ps-11 pe-3 text-[14px] outline-none placeholder:text-[#8A7A68] focus:ring-2 focus:ring-[#7C3AED]/50 dark:border-[#3A2F27] dark:bg-[#1E1814]" /></div>
    </header>
    <div role="tablist" aria-label={t('tabs.aria')} className="mt-4 grid grid-cols-3 gap-2">
      {STATUSES.map(status => <button key={status} role="tab" aria-selected={tab === status} onClick={() => { setTab(status); setCollectionId(null); requestAnimationFrame(() => { const el = gridRef.current; if (el && el.getBoundingClientRect().top > window.innerHeight * .75) el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }); }} className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-1 text-[13px] font-bold transition ${pill(tab === status)}`}>{label(status)}<span className={`rounded-full px-1.5 py-0.5 text-[11px] font-extrabold ${tab === status ? 'bg-[#EBE4FB] text-[#241A14]' : 'bg-white dark:bg-[#14100D]'}`}>{counts[status]}</span></button>)}
    </div>
    {error && <div role="status" className="mt-3 flex items-center justify-between gap-2 rounded-[14px] border-[1.5px] border-[#ECE7F3] bg-[#FFF3C4] p-3 text-[13px] text-[#241A14] dark:border-[#3A2F27] dark:bg-[#2A2312] dark:text-[#F1E8DA]">{error}<button onClick={() => void load()} className="shrink-0 font-bold underline underline-offset-4">{t('common:retry')}</button></div>}
    {loading && !books.length && <p role="status" className="py-4 text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{t('syncing')}</p>}

    {resume && !query && <section aria-label={t('resume.title')} className="mt-6">
      <div className="mb-2.5 flex items-end justify-between"><h2 className="font-serif text-[22px] font-bold tracking-[-0.02em]">{t('resume.title')}</h2><button onClick={() => { setTab('currently'); setCollectionId(null); gridRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }} className="flex min-h-[44px] items-center gap-1 text-[13px] font-bold text-[#7C3AED] dark:text-[#B9A2F1]">{t('resume.seeAll')}<ChevronRight className="h-4 w-4 rtl:rotate-180" /></button></div>
      <div className="relative flex gap-4 rounded-[20px] bg-[#F3EFF9] p-4 shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:border-[#3A2F27] dark:bg-[#1E1814] dark:shadow-none sm:gap-5">
        <span className="absolute -top-3 end-14 rounded-full bg-[#EBE4FB] px-2 py-0.5 text-[11px] font-extrabold text-[#241A14] shadow-[0_2px_12px_rgba(124,58,237,0.08)]">{t('resume.percentRead', { percent: percentText(resume.progress.percent) })}</span>
        <img src={cover(resume.story, 240)} alt={resume.story.title} onError={fallback(resume.story)} className="w-[92px] shrink-0 rounded-[10px] object-cover shadow-[0_4px_14px_rgba(36,26,20,.12)] sm:w-28" />
        <div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="line-clamp-2 font-serif text-[21px] font-bold leading-[1.05] tracking-[-0.025em]">{resume.story.title}</h3><p className="mt-1 truncate text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{resume.story.authorName}</p></div><button aria-label={favorites.includes(resume.story.id) ? t('favorites.remove') : t('favorites.add')} onClick={() => onToggleFavorite(resume.story.id)} className="-me-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center text-[#9B78EA]"><Bookmark className="h-5 w-5" fill={favorites.includes(resume.story.id) ? 'currentColor' : 'none'} /></button></div>
          <p className="mt-3 text-[12px] font-bold text-[#6B5A48] dark:text-[#B8A992]">{t('resume.chapterOf', { current: resume.progress.chapterIndex + 1, total: resume.story.chapters.filter(chapter => chapter.isPublished).length })}</p>
          {progressBar(resume.progress.percent, resume.story.title)}
          <button onClick={() => continueBook(resume)} className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] text-[14px] font-bold text-white transition active:scale-[.98]"><Play className="h-3.5 w-3.5" fill="currentColor" />{t('resume.resume')}</button>
        </div>
      </div>
    </section>}

    {!query && <section aria-label={t('collections.title')} className="mt-7">
      <div className="mb-3 flex items-center justify-between"><h2 className="font-serif text-[22px] font-bold tracking-[-0.02em]">{t('collections.title')}</h2><button onClick={() => openEditor()} className="flex min-h-[40px] items-center gap-1 rounded-full border-[1.5px] border-[#ECE7F3] bg-white px-3.5 text-[13px] font-bold dark:border-[#3A2F27] dark:bg-[#1E1814]"><Plus className="h-4 w-4" />{t('collections.create')}</button></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {collectionCard('favorites', t('collections.favorites'), favoriteBooks.map(book => book.story), 0)}
        {snapshot.collections.map((collection, index) => collectionCard(collection.id, collection.name, collection.books.map(row => books.find(book => book.story.id === row.storyId)?.story).filter(Boolean) as Story[], index + 1))}
        {!snapshot.collections.length && <button onClick={() => openEditor()} className="flex min-h-[132px] flex-col items-center justify-center gap-1 rounded-[20px] border-[1.5px] border-dashed border-[#8A7A68] bg-transparent p-4 text-[13px] font-bold text-[#6B5A48] dark:border-[#3A2F27] dark:text-[#B8A992]"><Plus className="h-6 w-6" />{t('collections.createFirst')}</button>}
      </div>
    </section>}

    <section ref={gridRef} aria-label={t('books.all')} className="mt-7 scroll-mt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-serif text-[22px] font-bold tracking-[-0.02em]">{collectionId === 'favorites' ? t('collections.favorites') : selectedCollection?.name || t('books.all')}</h2><div className="flex items-center gap-2">
        <select aria-label={t('books.sort')} value={sort} onChange={event => setSort(event.target.value as LibrarySort)} className="h-9 max-w-[120px] rounded-full border border-[#ECE7F3] bg-white px-2.5 text-[12px] font-bold outline-none focus:ring-2 focus:ring-[#7C3AED]/50 dark:border-[#3A2F27] dark:bg-[#1E1814]"><option value="recent">{t('books.sortRecent')}</option><option value="title">{t('books.sortTitle')}</option><option value="author">{t('books.sortAuthor')}</option></select>
        <div className="flex gap-1 rounded-full bg-[#F3EFF9] p-1 dark:bg-[#1E1814]"><button aria-label={t('books.gridView')} aria-pressed={view === 'grid'} onClick={() => setView('grid')} className={`rounded-full p-1.5 ${pill(view === 'grid')}`}><Grid2X2 className="h-4 w-4" /></button><button aria-label={t('books.listView')} aria-pressed={view === 'list'} onClick={() => setView('list')} className={`rounded-full p-1.5 ${pill(view === 'list')}`}><List className="h-4 w-4" /></button></div>
      </div></div>
      {collectionId && <button onClick={() => { setCollectionId(null); setTab('all'); }} className="mb-3 min-h-[36px] text-[13px] font-bold text-[#7C3AED] underline underline-offset-4 dark:text-[#B9A2F1]">{t('books.allShelves')} ×</button>}
      {visible.length ? <div className={view === 'grid' ? 'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4' : 'space-y-3'}>
        {visible.map((book, position) => <article key={book.story.id} data-book-id={book.story.id} className={`relative min-w-0 ${view === 'list' ? 'flex gap-4 rounded-[20px] bg-[#F3EFF9] p-3 dark:bg-[#1E1814]' : ''}`}>
          <button onClick={() => continueBook(book)} aria-label={t('books.open', { title: book.story.title })} className={`relative block ${view === 'list' ? 'w-[72px] shrink-0' : 'w-full'}`}>
            <img src={cover(book.story)} alt={book.story.title} onError={fallback(book.story)} loading="lazy" className={`w-full rounded-[7px] bg-[#F3EFF9] object-cover shadow-[0_4px_14px_rgba(36,26,20,.12)] transition-transform dark:bg-[#1E1814]  ${view === 'list' ? 'h-[104px]' : 'aspect-[2/3]'}`} />
            {view === 'grid' && <span className={`absolute -start-1 top-2 flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold text-[#241A14]  ${book.status === 'later' ? 'rotate-[-5deg] bg-[#9B78EA]' : 'rotate-[-4deg] bg-[#EBE4FB]'}`}><BookOpen className="h-3 w-3" />{label(book.status)}</span>}
          </button>
          <div className={`min-w-0 ${view === 'list' ? 'flex-1 pe-8' : ''}`}><h3 className={`line-clamp-2 font-serif text-[16px] font-semibold leading-[1.15] tracking-[-0.01em] ${view === 'list' ? 'mt-1 text-[#6A2FCF] dark:text-[#D7C9F7]' : 'mt-2'}`}>{book.story.title}</h3><p className="mt-0.5 truncate text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{book.story.authorName}{view === 'list' ? ` · ${label(book.status)}` : ''}</p>{progressBar(book.progress.percent, book.story.title)}
            {book.news > 0 && <p className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-[#7C3AED] dark:text-[#B9A2F1]"><Sparkles className="h-3 w-3" />{t('books.newChapters', { count: formatNumber(book.news) })}</p>}
          </div>
          <button onClick={() => setMenuId(menuId === book.story.id ? null : book.story.id)} aria-label={t('books.options', { title: book.story.title })} aria-expanded={menuId === book.story.id} className={`absolute flex h-8 w-8 items-center justify-center rounded-full border border-[#ECE7F3]/60 bg-white text-[#241A14] dark:border-[#3A2F27] dark:bg-[#14100D] dark:text-[#F1E8DA] ${view === 'list' ? 'end-2 top-2' : 'end-1 top-1'}`}><MoreHorizontal className="h-4 w-4" /></button>
          {menuId === book.story.id && <><button aria-label={t('books.closeOptions')} onClick={() => setMenuId(null)} className="fixed inset-0 z-20 cursor-default" /><div className="absolute end-0 top-10 z-30 min-w-[180px] rounded-[16px] border-[1.5px] border-[#ECE7F3] bg-white p-1.5 text-[13px] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:border-[#3A2F27] dark:bg-[#1E1814] dark:shadow-none">
            {STATUSES.map(status => <button key={status} onClick={() => setStatus(book.story.id, status)} className="flex min-h-[40px] w-full items-center justify-between rounded-[10px] px-2.5 text-start hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C]">{label(status)}{book.status === status && <Check className="h-4 w-4 text-[#7C3AED] dark:text-[#B9A2F1]" />}</button>)}
            <button onClick={() => { onToggleFavorite(book.story.id); setMenuId(null); }} className="block min-h-[40px] w-full rounded-[10px] px-2.5 text-start hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C]">{favorites.includes(book.story.id) ? t('favorites.remove') : t('favorites.add')}</button>
            <button onClick={() => { openEditor(undefined, book.story.id); setMenuId(null); }} className="block min-h-[40px] w-full rounded-[10px] px-2.5 text-start hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C]">{t('books.newCollectionWith')}</button>
          </div></>}
        </article>)}
      </div> : <div className="rounded-[22px] border-[1.5px] border-dashed border-[#8A7A68] px-5 py-8 text-center dark:border-[#3A2F27]"><BookOpen className="mx-auto mb-3 h-8 w-8 -rotate-6 text-[#8A7A68]" /><p className="font-serif text-[17px] font-bold tracking-[-0.02em]">{query ? t('empty.noMatch') : selectedCollection ? t('empty.collection') : t('empty.shelf', { shelf: tab === 'all' ? t('books.all') : label(tab) })}</p><button onClick={query ? () => setQuery('') : selectedCollection ? () => openEditor(selectedCollection) : onDiscover} className="mt-4 min-h-[44px] rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] px-5 text-[14px] font-extrabold whitespace-nowrap text-[#241A14] shadow-[0_2px_12px_rgba(124,58,237,0.08)]">{query ? t('empty.clearSearch') : selectedCollection ? t('empty.addBooks') : t('empty.discover')}</button></div>}
    </section>

    {dialog && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#241A14]/55 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={() => { if (!busy) setDialog(null); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="collection-dialog-title" onClick={event => event.stopPropagation()} className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-[22px] border-[1.5px] border-[#ECE7F3] bg-[#FAF8FD] p-5 text-[#241A14] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:border-[#3A2F27] dark:bg-[#1E1814] dark:text-[#F1E8DA] dark:shadow-none">
        <div className="flex items-center justify-between gap-2"><h2 id="collection-dialog-title" className="font-serif text-[24px] font-bold tracking-[-0.025em]">{dialog.id ? t('dialog.myCollection') : t('dialog.newCollection')}</h2><button aria-label={t('dialog.close')} disabled={busy} onClick={() => setDialog(null)} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C]"><X className="h-5 w-5" /></button></div>
        <form onSubmit={saveCollection} className="mt-4 space-y-3"><label className="block text-[13px] font-bold">{t('dialog.name')}<input autoFocus maxLength={80} required value={dialog.name} onChange={event => setDialog({ ...dialog, name: event.target.value })} placeholder={t('dialog.namePlaceholder')} className="mt-1.5 w-full rounded-[14px] border-[1.5px] border-[#ECE7F3] bg-white p-3 text-[14px] font-normal outline-none focus:ring-2 focus:ring-[#7C3AED]/50 dark:border-[#3A2F27] dark:bg-[#14100D]" /></label><button disabled={busy || !dialog.name.trim()} className="min-h-[44px] w-full rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] text-[14px] font-extrabold text-[#241A14] shadow-[0_2px_12px_rgba(124,58,237,0.08)] disabled:opacity-50">{busy ? t('dialog.saving') : dialog.id ? t('dialog.saveName') : t('dialog.create')}</button></form>
        {dialogError && <p role="alert" className="mt-3 text-[13px] font-bold text-[#B3261E] dark:text-[#FF8A70]">{dialogError}</p>}
        {dialog.id && <><h3 className="mt-6 font-serif text-[18px] font-bold tracking-[-0.02em]">{t('dialog.manageBooks')}</h3><input aria-label={t('dialog.searchBook')} type="search" value={bookQuery} onChange={event => setBookQuery(event.target.value)} placeholder={t('dialog.searchPlaceholder')} className="mt-2 w-full rounded-[14px] border-[1.5px] border-[#ECE7F3] bg-white p-2.5 text-[14px] outline-none focus:ring-2 focus:ring-[#7C3AED]/50 dark:border-[#3A2F27] dark:bg-[#14100D]" /><div className="mt-2 max-h-[30dvh] space-y-1 overflow-y-auto">
          {published.filter(story => normalizeSearch(`${story.title} ${story.authorName}`).includes(normalizeSearch(bookQuery))).map(story => <label key={story.id} className="flex cursor-pointer items-center gap-2.5 rounded-[12px] p-2 hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C]"><input type="checkbox" disabled={busy} checked={snapshot.collections.find(collection => collection.id === dialog.id)?.books.some(book => book.storyId === story.id) || false} onChange={event => void changeMembership(story.id, event.target.checked)} className="h-4 w-4 accent-[#7C3AED]" /><img src={cover(story, 80)} alt="" onError={fallback(story)} className="h-10 w-7 -rotate-2 rounded-[4px] object-cover shadow-[2px_2px_0_rgba(36,26,20,.25)]" /><span className="min-w-0 text-[13px]"><strong className="block truncate font-serif">{story.title}</strong><span className="text-[#6B5A48] dark:text-[#B8A992]">{story.authorName}</span></span></label>)}
        </div><p className="plume-hand mt-2 -rotate-1 text-[18px] leading-tight text-[#6B5A48] dark:text-[#B8A992]">{t('dialog.checkedHint')}</p>
        {confirmDelete ? <div className="mt-4 rounded-[14px] border-[1.5px] border-[#B3261E] bg-[#FFE3DA] p-3 text-[13px] dark:bg-[#2A1A15]"><p>{t('dialog.deleteConfirm')}</p><div className="mt-2 flex gap-4"><button disabled={busy} onClick={() => void removeCollection()} className="min-h-[40px] font-bold text-[#B3261E] underline underline-offset-4 dark:text-[#FF8A70]">{t('dialog.deleteAction')}</button><button onClick={() => setConfirmDelete(false)} className="min-h-[40px] underline underline-offset-4">{t('common:cancel')}</button></div></div> : <button onClick={() => setConfirmDelete(true)} className="mt-4 flex min-h-[40px] items-center gap-1 text-[13px] font-bold text-[#B3261E] underline underline-offset-4 dark:text-[#FF8A70]"><Trash2 className="h-4 w-4" />{t('dialog.delete')}</button>}
        <button disabled={busy} onClick={() => setDialog(null)} className="sticky bottom-0 mt-4 min-h-[44px] w-full rounded-full border-[1.5px] border-[#ECE7F3] bg-white text-[14px] font-bold whitespace-nowrap dark:border-[#3A2F27] dark:bg-[#14100D]">{t('dialog.done')}</button></>}
      </div>
    </div>}
  </div>;
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * « Ton mois sur PLUME » : recap mensuel en diapositives (lecture, ecriture,
 * communaute), puis une carte resume a partager en image (reseaux sociaux).
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';
import { X, Share2, ChevronLeft, ChevronRight, BookOpen, PenTool, Heart, Feather } from 'lucide-react';
import { authHeaders } from '../../utils/auth';
import { showToast } from '../../utils/native';
import { labelGenre } from '../../i18n/taxonomy';
import { useAndroidBack } from '../../utils/backButton';
import i18n from '../../i18n';

export const RECAP_EVENT = 'plume:open-recap';

interface Recap {
  month: string;
  reading: { chaptersRead: number; storiesFinished: number; storiesStarted: number; topGenre: string | null; topStory: { id: string; title: string; cover: string | null } | null };
  writing: { wordsWritten: number; chaptersPublished: number; readsReceived: number; likesReceived: number; newFollowers: number };
  community: { commentsPosted: number; likesGiven: number };
}

const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const fmt = (n: number) => n.toLocaleString(i18n.language);

/** Partage l'image de la carte : feuille de partage Android, ou web. */
async function shareImage(dataUrl: string, text: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const file = await Filesystem.writeFile({ path: `plume-recap-${Date.now()}.png`, data: dataUrl.split(',')[1], directory: Directory.Cache });
    await Share.share({ text, files: [file.uri] });
    return;
  }
  const blob = await (await fetch(dataUrl)).blob();
  const file = new File([blob], 'plume-recap.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
  const a = document.createElement('a');
  a.href = dataUrl; a.download = 'plume-recap.png'; a.click();
}

export default function MonthlyRecap({ username }: { username: string }) {
  const { t } = useTranslation('misc');
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [data, setData] = useState<Recap | null>(null);
  const [error, setError] = useState(false);
  const [slide, setSlide] = useState(0);
  const [sharing, setSharing] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Retour Android et Echap : ferment le recap (pas l'ecran derriere).
  useAndroidBack(() => { if (!open) return false; setOpen(false); return true; });
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    const onOpen = () => { setOpen(true); setSlide(0); };
    window.addEventListener(RECAP_EVENT, onOpen);
    return () => window.removeEventListener(RECAP_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setData(null); setError(false);
    fetch(`/api/me/recap?month=${month}`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Recap) => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [open, month, reloadKey]);

  if (!open) return null;

  const now = new Date();
  const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const monthLabel = (key: string) => {
    const [y, m] = key.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' });
  };
  const wrote = !!data && (data.writing.wordsWritten > 0 || data.writing.chaptersPublished > 0 || data.writing.readsReceived > 0);
  const slides = data ? ['intro', 'reading', ...(wrote ? ['writing'] : []), 'community', 'card'] : [];
  const last = slides.length - 1;
  const current = slides[slide];

  const share = async () => {
    if (!cardRef.current || !data) return;
    setSharing(true);
    try {
      const { toPng } = await import('html-to-image');
      const png = await toPng(cardRef.current, { pixelRatio: 2, cacheBust: true });
      await shareImage(png, t('recap.shareText', { month: monthLabel(data.month) }));
    } catch {
      showToast(t('recap.shareFailed'));
    } finally {
      setSharing(false);
    }
  };

  const Big = ({ value, label }: { value: number; label: string }) => (
    <div className="text-center">
      <p className="font-serif text-[64px] font-extrabold leading-none tracking-[-0.03em]">{fmt(value)}</p>
      <p className="mt-2 text-[17px] font-semibold opacity-90">{label}</p>
    </div>
  );
  const Row = ({ value, label }: { value: string | number; label: string }) => (
    <div className="flex items-baseline justify-between gap-3 border-b border-white/20 py-2">
      <span className="text-[15px] opacity-90">{label}</span>
      <span className="font-serif text-[22px] font-bold">{typeof value === 'number' ? fmt(value) : value}</span>
    </div>
  );

  const bg = {
    intro: 'from-[#7C3AED] to-[#4C1D95]',
    reading: 'from-[#6A2FCF] to-[#2A1659]',
    writing: 'from-[#7A5208] via-[#6A2FCF] to-[#4C1D95]',
    community: 'from-[#BE185D] to-[#6A2FCF]',
    card: 'from-[#F5F2FD] to-[#EBE4FB]',
  }[current || 'intro'];

  return createPortal(
    <div className="fixed inset-0 z-[2147482500] bg-black/80 flex items-center justify-center" role="dialog" aria-modal="true" aria-label={t('recap.title')}>
      <div className={`relative w-full h-full sm:h-[min(92vh,760px)] sm:max-w-sm sm:rounded-3xl overflow-hidden bg-gradient-to-b ${bg} ${current === 'card' ? 'text-[#241A14]' : 'text-white'} flex flex-col`} style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {/* Barres de progression + fermer */}
        <div className="flex items-center gap-1.5 px-4 pt-3">
          {slides.map((s, i) => <span key={s} className={`h-1 flex-1 rounded-full ${i <= slide ? (current === 'card' ? 'bg-[#7C3AED]' : 'bg-white') : (current === 'card' ? 'bg-[#D7C9F7]' : 'bg-white/30')}`} />)}
          <button type="button" onClick={() => setOpen(false)} aria-label={t('recap.close')} className="ms-2 w-11 h-11 rounded-full flex items-center justify-center"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex-1 flex flex-col justify-center px-7 gap-6 min-h-0">
          {!data && !error && <p className="text-center plume-hand text-2xl">{t('recap.loading')}</p>}
          {error && (
            <div className="text-center space-y-4">
              <p>{t('recap.error')}</p>
              <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="min-h-[44px] px-5 rounded-full bg-white text-[#5626A8] font-bold">{t('recap.retry')}</button>
            </div>
          )}

          {current === 'intro' && (
            <div className="text-center space-y-5">
              <Feather className="w-14 h-14 mx-auto" aria-hidden />
              <p className="plume-hand text-[26px]">{t('recap.hello', { name: username })}</p>
              <h2 className="font-serif text-[40px] font-extrabold leading-[1.05] tracking-[-0.02em]">{t('recap.introTitle', { month: monthLabel(data!.month) })}</h2>
              <div className="flex justify-center gap-2 pt-2">
                {[monthKey(prev), monthKey(now)].map((k) => (
                  <button key={k} type="button" onClick={() => setMonth(k)} className={`min-h-[44px] px-4 rounded-full text-[14px] font-bold ${month === k ? 'bg-white text-[#5626A8]' : 'bg-white/15'}`}>{monthLabel(k)}</button>
                ))}
              </div>
            </div>
          )}

          {current === 'reading' && (
            <div className="space-y-7">
              <p className="flex items-center justify-center gap-2 text-[15px] font-bold uppercase tracking-wide opacity-90"><BookOpen className="w-5 h-5" aria-hidden />{t('recap.readingTitle')}</p>
              <Big value={data!.reading.chaptersRead} label={t('recap.chaptersRead', { count: data!.reading.chaptersRead })} />
              <div>
                <Row value={data!.reading.storiesStarted} label={t('recap.storiesStarted')} />
                <Row value={data!.reading.storiesFinished} label={t('recap.storiesFinished')} />
                {data!.reading.topGenre && <Row value={labelGenre(data!.reading.topGenre)} label={t('recap.topGenre')} />}
              </div>
              {data!.reading.topStory && (
                <div className="flex items-center gap-3 rounded-2xl bg-white/12 p-3">
                  {data!.reading.topStory.cover && <img src={data!.reading.topStory.cover} alt="" className="w-12 h-16 rounded-lg object-cover" />}
                  <div className="min-w-0"><p className="text-[12px] opacity-90">{t('recap.topStory')}</p><p className="font-serif text-[18px] font-bold truncate">{data!.reading.topStory.title}</p></div>
                </div>
              )}
            </div>
          )}

          {current === 'writing' && (
            <div className="space-y-7">
              <p className="flex items-center justify-center gap-2 text-[15px] font-bold uppercase tracking-wide opacity-90"><PenTool className="w-5 h-5" aria-hidden />{t('recap.writingTitle')}</p>
              <Big value={data!.writing.wordsWritten} label={t('recap.wordsWritten')} />
              <div>
                <Row value={data!.writing.chaptersPublished} label={t('recap.chaptersPublished')} />
                <Row value={data!.writing.readsReceived} label={t('recap.readsReceived')} />
                <Row value={data!.writing.likesReceived} label={t('recap.likesReceived')} />
                <Row value={data!.writing.newFollowers} label={t('recap.newFollowers')} />
              </div>
            </div>
          )}

          {current === 'community' && (
            <div className="space-y-7">
              <p className="flex items-center justify-center gap-2 text-[15px] font-bold uppercase tracking-wide opacity-90"><Heart className="w-5 h-5" aria-hidden />{t('recap.communityTitle')}</p>
              <Big value={data!.community.commentsPosted} label={t('recap.commentsPosted')} />
              <div><Row value={data!.community.likesGiven} label={t('recap.likesGiven')} /></div>
            </div>
          )}

          {current === 'card' && data && (
            <div className="space-y-4">
              {/* Carte partagee en image : format portrait, aux couleurs de PLUME. */}
              <div ref={cardRef} className="mx-auto w-full max-w-[300px] aspect-[9/14] rounded-3xl bg-gradient-to-b from-[#7C3AED] to-[#2A1659] text-white p-6 flex flex-col">
                <div className="flex items-center gap-2"><Feather className="w-6 h-6" aria-hidden /><span className="font-bold tracking-[0.2em] text-[14px]">PLUME</span></div>
                <p className="mt-4 plume-hand text-[20px]">{username}</p>
                <p className="font-serif text-[26px] font-extrabold leading-tight capitalize">{monthLabel(data.month)}</p>
                <div className="mt-auto grid grid-cols-2 gap-3">
                  {[
                    [data.reading.chaptersRead, t('recap.cardChapters')],
                    [data.reading.storiesFinished, t('recap.cardFinished')],
                    [data.writing.wordsWritten, t('recap.cardWords')],
                    [data.community.commentsPosted, t('recap.cardComments')],
                  ].map(([v, l]) => (
                    <div key={String(l)} className="rounded-2xl bg-white/12 p-3">
                      <p className="font-serif text-[26px] font-extrabold leading-none">{fmt(Number(v))}</p>
                      <p className="text-[11px] mt-1 opacity-90">{l}</p>
                    </div>
                  ))}
                </div>
                {data.reading.topGenre && <p className="mt-3 text-[12px] opacity-90">{t('recap.cardGenre', { genre: labelGenre(data.reading.topGenre) })}</p>}
              </div>
              <button type="button" onClick={share} disabled={sharing} className="mx-auto flex items-center justify-center gap-2 w-full max-w-[300px] min-h-[48px] rounded-full bg-[#7C3AED] text-white font-bold disabled:opacity-60">
                <Share2 className="w-4 h-4" aria-hidden />{sharing ? t('recap.sharing') : t('recap.share')}
              </button>
            </div>
          )}
        </div>

        {data && (
          <div className="flex justify-between px-4 pb-4">
            <button type="button" disabled={slide === 0} onClick={() => setSlide((s) => Math.max(0, s - 1))} aria-label={t('recap.prev')} className="w-12 h-12 rounded-full flex items-center justify-center disabled:opacity-30"><ChevronLeft className="w-6 h-6 rtl:rotate-180" /></button>
            <button type="button" disabled={slide === last} onClick={() => setSlide((s) => Math.min(last, s + 1))} aria-label={t('recap.next')} className="w-12 h-12 rounded-full flex items-center justify-center disabled:opacity-30"><ChevronRight className="w-6 h-6 rtl:rotate-180" /></button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

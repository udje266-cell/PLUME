/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * « Signaler un bug » (beta) : capture automatique de l'ecran affiche juste
 * avant l'ouverture, description libre, envoi aux administrateurs avec la
 * capture (Cloudinary), l'ecran concerne, la version et l'appareil.
 */

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Bug, X, ImageOff } from 'lucide-react';
import { authHeaders } from '../../utils/auth';
import { uploadImageToCloudinary } from '../../utils/uploadImage';
import { showToast } from '../../utils/native';
import { APP_VERSION } from '../../appVersion';

export const BUG_REPORT_EVENT = 'plume:report-bug';
const MAX_TEXT = 2000;

/** Capture l'ecran courant (avant d'ouvrir la fenetre). */
async function captureScreen(): Promise<string | null> {
  try {
    const { toJpeg } = await import('html-to-image');
    return await toJpeg(document.body, {
      quality: 0.7,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
      cacheBust: true,
      // Les medias distants sans CORS feraient echouer la capture.
      filter: (node) => !(node instanceof HTMLVideoElement || node instanceof HTMLIFrameElement),
    });
  } catch {
    return null;
  }
}

async function dataUrlToFile(dataUrl: string): Promise<File> {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], `bug-${Date.now()}.jpg`, { type: 'image/jpeg' });
}

export default function BugReportSheet() {
  const { t } = useTranslation('settings');
  const [open, setOpen] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const [attach, setAttach] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const onOpen = async () => {
      // On laisse le menu se refermer pour capturer l'ecran « vrai ».
      await new Promise((r) => setTimeout(r, 350));
      setShot(await captureScreen());
      setAttach(true);
      setOpen(true);
    };
    window.addEventListener(BUG_REPORT_EVENT, onOpen);
    return () => window.removeEventListener(BUG_REPORT_EVENT, onOpen);
  }, []);

  if (!open) return null;

  const send = async () => {
    const body = text.trim();
    if (body.length < 5) { showToast(t('help.reportEmpty')); return; }
    setSending(true);
    try {
      let screenshotUrl: string | undefined;
      if (attach && shot) {
        try { screenshotUrl = await uploadImageToCloudinary(await dataUrlToFile(shot)); } catch { /* envoi sans capture */ }
      }
      const r = await fetch('/api/support/report', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          text: body,
          device: `${navigator.userAgent} · v${APP_VERSION} · ${window.innerWidth}x${window.innerHeight}`,
          page: `${location.pathname}${location.hash}`,
          screenshotUrl,
        }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
      showToast(t('help.reportSent'));
      setText('');
      setOpen(false);
    } catch (err) {
      showToast(t('help.reportFailed', { reason: (err as Error).message || t('help.connection') }));
    } finally {
      setSending(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[2147483000] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3" onClick={() => !sending && setOpen(false)}>
      <div role="dialog" aria-modal="true" aria-label={t('bug.title')} className="w-full max-w-md rounded-3xl bg-[#FAF8FD] dark:bg-[#14100D] p-5 space-y-3" style={{ marginBottom: 'env(safe-area-inset-bottom)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <span className="w-9 h-9 rounded-full bg-[#7C3AED] text-white flex items-center justify-center"><Bug className="w-5 h-5" aria-hidden /></span>
          <h2 className="font-serif text-xl font-bold text-[#241A14] dark:text-[#F1E8DA] flex-1">{t('bug.title')}</h2>
          <button type="button" disabled={sending} onClick={() => setOpen(false)} aria-label={t('bug.close')} className="w-11 h-11 rounded-full flex items-center justify-center text-[#6B5A48] dark:text-[#B8A992] hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C] disabled:opacity-40"><X className="w-5 h-5" /></button>
        </div>
        <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{t('bug.intro')}</p>
        <textarea
          id="bug-report-text"
          value={text}
          maxLength={MAX_TEXT}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder={t('bug.placeholder')}
          className="w-full rounded-2xl border border-[#D7C9F7] dark:border-[#3A2F27] bg-white dark:bg-[#1E1814] px-3 py-2 text-[16px] text-[#241A14] dark:text-[#F1E8DA] outline-none focus:border-[#7C3AED]"
        />
        {shot ? (
          <label className="flex items-center gap-3 rounded-2xl border border-[#ECE7F3] dark:border-[#3A2F27] p-2 cursor-pointer">
            <img src={shot} alt={t('bug.shotAlt')} className={`w-14 h-24 object-cover object-top rounded-lg border border-[#ECE7F3] dark:border-[#3A2F27] ${attach ? '' : 'opacity-40'}`} />
            <span className="flex-1 text-[13px] font-semibold text-[#241A14] dark:text-[#F1E8DA]">{t('bug.attach')}</span>
            <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} className="w-5 h-5 accent-[#7C3AED]" />
          </label>
        ) : (
          <p className="flex items-center gap-2 text-[12px] text-[#6B5A48] dark:text-[#B8A992]"><ImageOff className="w-4 h-4" aria-hidden />{t('bug.noShot')}</p>
        )}
        <button type="button" onClick={send} disabled={sending} className="w-full min-h-[48px] rounded-full bg-[#7C3AED] text-white font-bold disabled:opacity-60">
          {sending ? t('bug.sending') : t('bug.send')}
        </button>
      </div>
    </div>,
    document.body,
  );
}

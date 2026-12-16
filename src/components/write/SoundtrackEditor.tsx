/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Fenetre « OST du chapitre » de l'auteur : une musique pour tout le chapitre
 * ou par passage (lien YouTube, lien Spotify, ambiance PLUME, ou silence).
 * Chaque musique part d'un paragraphe et dure jusqu'au repere suivant.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Music2, Play, Square, Trash2 } from 'lucide-react';
import { contentToParagraphs } from '../../utils/chapterParagraphs';
import { uploadMusicToCloudinary } from '../../utils/uploadImage';
import { AmbientPlayer } from '../../utils/ambientAudio';
import {
  AMBIENT_IDS, CUE_TITLE_MAX, MAX_CUES, formatClock, normalizeSoundtrack, parseClock, parseSpotify, parseYouTube,
  type AmbientId, type CueSource, type SoundtrackCue,
} from '../../utils/soundtrack';

const EXCERPT_CHARS = 60;
const FIELD = 'w-full min-h-[48px] rounded-2xl border border-[#D7C9F7] dark:border-[#3A2F27] bg-white dark:bg-[#1E1814] px-3 text-[16px] text-[#241A14] dark:text-[#F1E8DA]';
const LABEL = 'block text-[12px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1';

interface Props {
  chapterContent: string;
  initial: SoundtrackCue[] | null | undefined;
  onClose: () => void;
  onSave: (cues: SoundtrackCue[] | null) => void;
}

export default function SoundtrackEditor({ chapterContent, initial, onClose, onSave }: Props) {
  const { t } = useTranslation('soundtrack');
  const [cues, setCues] = useState<SoundtrackCue[]>(() => normalizeSoundtrack(initial) || []);
  const paragraphs = useMemo(() => contentToParagraphs(chapterContent), [chapterContent]);
  const [from, setFrom] = useState(0);
  // Fin du passage : -1 = jusqu'au repere suivant (ou fin du chapitre).
  const [to, setTo] = useState(-1);
  const [source, setSource] = useState<CueSource>('ambient');
  const [link, setLink] = useState('');
  const [ambient, setAmbient] = useState<AmbientId>('rain');
  const [title, setTitle] = useState('');
  const [clipStart, setClipStart] = useState('');
  const [clipEnd, setClipEnd] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [audioName, setAudioName] = useState('');
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [certified, setCertified] = useState(false);

  const pickAudio = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setAudioUrl('');
    setAudioName(file.name);
    setUploadPct(0);
    try {
      setAudioUrl(await uploadMusicToCloudinary(file, setUploadPct));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('editor.uploadFailed'));
      setAudioName('');
    } finally {
      setUploadPct(null);
    }
  };
  const [error, setError] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const previewRef = useRef<AmbientPlayer | null>(null);

  useEffect(() => () => previewRef.current?.dispose(), []);

  const stopPreview = () => { previewRef.current?.stop(); setPreviewing(false); };
  const togglePreview = () => {
    if (previewing) return stopPreview();
    const p = previewRef.current || (previewRef.current = new AmbientPlayer());
    void p.play(ambient);
    setPreviewing(true);
  };

  const excerpt = (i: number) => {
    const text = (paragraphs[i]?.text || '').replace(/\s+/g, ' ').trim();
    return text.length > EXCERPT_CHARS ? `${text.slice(0, EXCERPT_CHARS)}…` : text;
  };
  const whereLabel = (n: number) => (n === 0 ? t('editor.whole') : t('editor.paragraph', { n: n + 1, excerpt: excerpt(n) }));
  const cueLabel = (c: SoundtrackCue) => {
    if (c.title) return c.title;
    if (c.source === 'ambient') return t(`ambient.${c.ref}`);
    if (c.source === 'silence') return t('editor.silence');
    if (c.source === 'audio') return t('editor.audio');
    return t(`editor.${c.source}`);
  };

  const add = () => {
    setError('');
    let ref = '';
    if (source === 'youtube') { ref = parseYouTube(link) || ''; if (!ref) return setError(t('editor.badYoutube')); }
    if (source === 'spotify') { ref = parseSpotify(link) || ''; if (!ref) return setError(t('editor.badSpotify')); }
    if (source === 'ambient') ref = ambient;
    if (source === 'audio') {
      if (!audioUrl) return setError(t('editor.audioMissing'));
      if (!certified) return setError(t('editor.certifyMissing'));
      ref = audioUrl;
    }
    let start: number | undefined;
    let end: number | undefined;
    if (source === 'youtube' || source === 'spotify' || source === 'audio') {
      const s = parseClock(clipStart);
      const e = parseClock(clipEnd);
      if (s === null || e === null || (e !== undefined && e <= (s || 0))) return setError(t('editor.badClip'));
      start = s;
      end = e;
    }
    const next = normalizeSoundtrack([...cues.filter((c) => c.from !== from), { from, source, ref, title: title.trim(), start, end, ...(to >= from ? { to } : {}), ...(source === 'audio' ? { certified: true as const } : {}) }]) || [];
    if (next.length > MAX_CUES) return setError(t('editor.max', { n: MAX_CUES }));
    stopPreview();
    setCues(next);
    setLink('');
    setTitle('');
    setClipStart('');
    setClipEnd('');
    setTo(-1);
    setAudioUrl('');
    setAudioName('');
    setCertified(false);
  };

  return createPortal(
    <div className="fixed inset-0 z-[2147483000] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="ost-editor-title" className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl bg-[#FAF8FD] dark:bg-[#14100D] p-6 space-y-4 text-[#241A14] dark:text-[#F1E8DA]" style={{ marginBottom: 'env(safe-area-inset-bottom)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <span className="w-9 h-9 rounded-full bg-[#7C3AED] text-white flex items-center justify-center"><Music2 className="w-5 h-5" aria-hidden /></span>
          <h3 id="ost-editor-title" className="font-serif text-xl font-bold">{t('editor.title')}</h3>
        </div>
        <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{t('editor.hint')}</p>

        {cues.length === 0 ? (
          <p className="text-[13px] italic text-[#9A8F86]">{t('editor.empty')}</p>
        ) : (
          <ul className="space-y-2" aria-label={t('editor.title')}>
            {cues.map((c) => (
              <li key={c.from} className="flex items-center gap-2 rounded-2xl border border-[#E7DFF5] dark:border-[#3A2F27] bg-white dark:bg-[#1E1814] px-3 py-2">
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-bold truncate">{cueLabel(c)}</span>
                  <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992] truncate">{whereLabel(c.from)}</span>
                  {c.to !== undefined && <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992] truncate">{t('editor.untilParagraph', { n: c.to + 1, excerpt: excerpt(c.to) })}</span>}
                  {(c.start || c.end) ? (
                    <span className="block text-[12px] font-bold text-[#5626A8] dark:text-[#D7C9F7]">{formatClock(c.start || 0)} → {c.end ? formatClock(c.end) : t('editor.clipToEnd')}</span>
                  ) : null}
                </span>
                <button type="button" onClick={() => setCues(cues.filter((x) => x.from !== c.from))} aria-label={`${t('editor.remove')} : ${cueLabel(c)}`} className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#B42318]">
                  <Trash2 className="w-4 h-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-[#E7DFF5] dark:border-[#3A2F27] pt-4 space-y-3">
          <h4 className="text-[15px] font-bold">{t('editor.add')}</h4>
          <div>
            <label htmlFor="ost-from" className={LABEL}>{t('editor.where')}</label>
            <select id="ost-from" value={from} onChange={(e) => { const v = Number(e.target.value); setFrom(v); if (to !== -1 && to < v) setTo(-1); }} className={FIELD}>
              {paragraphs.length === 0 && <option value={0}>{t('editor.whole')}</option>}
              {paragraphs.map((_, i) => <option key={i} value={i}>{whereLabel(i)}</option>)}
            </select>
          </div>
          {source !== 'silence' && (
          <div>
            <label htmlFor="ost-to" className={LABEL}>{t('editor.until')}</label>
            <select id="ost-to" value={to} onChange={(e) => setTo(Number(e.target.value))} className={FIELD}>
              <option value={-1}>{t('editor.untilNext')}</option>
              {paragraphs.map((_, i) => (i >= from ? <option key={i} value={i}>{t('editor.untilParagraph', { n: i + 1, excerpt: excerpt(i) })}</option> : null))}
            </select>
          </div>
          )}
          <fieldset>
            <legend className={LABEL}>{t('editor.source')}</legend>
            <div className="grid grid-cols-2 gap-2">
              {(['ambient', 'audio', 'youtube', 'spotify', 'silence'] as CueSource[]).map((s) => (
                <label key={s} className={`min-h-[44px] rounded-2xl border px-3 flex items-center gap-2 text-[13px] font-bold cursor-pointer ${source === s ? 'border-[#7C3AED] bg-[#EFE9F7] dark:bg-[#2A221C]' : 'border-[#E7DFF5] dark:border-[#3A2F27]'}`}>
                  <input type="radio" name="ost-source" value={s} checked={source === s} onChange={() => { setSource(s); setError(''); }} className="accent-[#7C3AED]" />
                  {t(`editor.${s}`)}
                </label>
              ))}
            </div>
          </fieldset>
          {(source === 'youtube' || source === 'spotify') && (
            <div>
              <label htmlFor="ost-link" className={LABEL}>{t('editor.link')}</label>
              <input id="ost-link" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder={source === 'youtube' ? 'https://youtu.be/…' : 'https://open.spotify.com/track/…'} className={FIELD} />

            </div>
          )}
          {source === 'audio' && (
            <div className="space-y-2">
              <label htmlFor="ost-audio" className={LABEL}>{t('editor.audioPick')}</label>
              <input id="ost-audio" type="file" accept="audio/*,.mp3,.m4a,.ogg,.wav,.flac" onChange={(e) => { void pickAudio(e.target.files?.[0]); e.target.value = ''; }} className="block w-full text-[14px] file:me-3 file:min-h-[44px] file:px-4 file:rounded-full file:border-0 file:bg-[#EFE9F7] file:text-[#5626A8] file:font-bold" />
              {uploadPct !== null && <p className="text-[12px] font-bold text-[#5626A8] dark:text-[#D7C9F7]" role="status">{t('editor.uploading', { pct: uploadPct })}</p>}
              {audioUrl && <p className="text-[12px] font-bold text-[#067647]">✓ {audioName}</p>}
              <p className="text-[11px] text-[#9A8F86]">{t('editor.audioHint')}</p>
              <label className="flex items-start gap-2 text-[13px] cursor-pointer">
                <input id="ost-certify" type="checkbox" checked={certified} onChange={(e) => setCertified(e.target.checked)} className="w-5 h-5 mt-0.5 shrink-0 accent-[#7C3AED]" />
                <span>{t('editor.certify')}</span>
              </label>
            </div>
          )}
          {(source === 'youtube' || source === 'spotify' || source === 'audio') && (
            <div>
              <div className="grid grid-cols-2 gap-2 ">
                <div>
                  <label htmlFor="ost-start" className={LABEL}>{t('editor.clipStart')}</label>
                  <input id="ost-start" inputMode="numeric" value={clipStart} onChange={(e) => setClipStart(e.target.value)} placeholder="0:04" className={FIELD} />
                </div>
                <div>
                  <label htmlFor="ost-end" className={LABEL}>{t('editor.clipEnd')}</label>
                  <input id="ost-end" inputMode="numeric" value={clipEnd} onChange={(e) => setClipEnd(e.target.value)} placeholder="1:12" className={FIELD} />
                </div>
              </div>
              <p className="text-[11px] text-[#9A8F86] mt-1">{t('editor.clipHint')}</p>
            </div>
          )}
          {source === 'ambient' && (
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label htmlFor="ost-ambient" className={LABEL}>{t('editor.ambient')}</label>
                <select id="ost-ambient" value={ambient} onChange={(e) => { setAmbient(e.target.value as AmbientId); stopPreview(); }} className={FIELD}>
                  {AMBIENT_IDS.map((id) => <option key={id} value={id}>{t(`ambient.${id}`)}</option>)}
                </select>
              </div>
              <button type="button" onClick={togglePreview} className="min-h-[48px] px-4 rounded-full border border-[#D7C9F7] dark:border-[#3A2F27] font-bold text-[13px] text-[#5626A8] dark:text-[#D7C9F7] inline-flex items-center gap-1.5">
                {previewing ? <Square className="w-4 h-4" aria-hidden /> : <Play className="w-4 h-4" aria-hidden />}
                {previewing ? t('editor.stopPreview') : t('editor.preview')}
              </button>
            </div>
          )}
          {source !== 'silence' && (
            <div>
              <label htmlFor="ost-title" className={LABEL}>{t('editor.name')}</label>
              <input id="ost-title" value={title} maxLength={CUE_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} className={FIELD} />
            </div>
          )}
          {error && <p role="alert" className="text-[13px] text-[#B42318]">{error}</p>}
          <button type="button" onClick={add} className="w-full min-h-[48px] rounded-full border-[1.5px] border-[#7C3AED] text-[#5626A8] dark:text-[#D7C9F7] font-bold">{t('editor.confirmAdd')}</button>
          <p className="text-[11px] text-[#9A8F86]">{t('editor.rights')}</p>
        </div>

        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 min-h-[48px] rounded-full border border-[#D7C9F7] dark:border-[#3A2F27] font-bold text-[#5626A8] dark:text-[#D7C9F7]">{t('editor.cancel')}</button>
          <button type="button" onClick={() => { stopPreview(); onSave(cues.length ? cues : null); }} className="flex-1 min-h-[48px] rounded-full bg-[#7C3AED] text-white font-bold">{t('editor.save')}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

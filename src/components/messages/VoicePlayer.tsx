import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Mic, Pause, Play } from 'lucide-react';

const BARS = 34;

/** Onde « stable » propre a chaque note (meme dessin a chaque affichage). */
function waveform(seed: string): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Array.from({ length: BARS }, (_, i) => {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
    const r = ((h >>> 0) % 1000) / 1000;
    const envelope = 0.55 + 0.45 * Math.sin((i / BARS) * Math.PI);
    return Math.max(0.18, r * envelope);
  });
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * Note vocale facon WhatsApp : bouton lecture, onde avec point de progression
 * (appui pour se placer), duree a gauche, heure a droite, photo de
 * l'expediteur avec un petit micro.
 */
export default function VoicePlayerMockup({ durationStr, isSentByMe, audioUrl, avatar, footer }: {
  durationStr: string;
  isSentByMe: boolean;
  audioUrl?: string;
  /** Photo de l'expediteur (affichee a droite avec un micro). */
  avatar?: string | null;
  /** Heure + coches, en bas a droite. */
  footer?: ReactNode;
}) {
  const { t } = useTranslation('messages');
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bars = useMemo(() => waveform(audioUrl || durationStr), [audioUrl, durationStr]);

  useEffect(() => {
    if (!audioUrl) return;
    const a = audioRef.current;
    if (!a) return;
    const onTime = () => { setElapsed(a.currentTime); setProgress(a.duration ? a.currentTime / a.duration : 0); };
    const onEnd = () => { setIsPlaying(false); setProgress(0); setElapsed(0); };
    const onPause = () => setIsPlaying(false);
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('ended', onEnd);
    a.addEventListener('pause', onPause);
    return () => { a.removeEventListener('timeupdate', onTime); a.removeEventListener('ended', onEnd); a.removeEventListener('pause', onPause); };
  }, [audioUrl]);

  const togglePlay = () => {
    // Pas d'URL audio (anciennes notes) : bouton inactif, note « indisponible ».
    if (!audioUrl) return;
    const a = audioRef.current;
    if (!a) return;
    if (isPlaying) { a.pause(); setIsPlaying(false); }
    else { a.play().then(() => setIsPlaying(true)).catch(() => {}); }
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audioRef.current;
    if (!a || !audioUrl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const go = () => { if (a.duration) { a.currentTime = ratio * a.duration; setProgress(ratio); } };
    if (a.readyState >= 1) go(); else { a.preload = 'metadata'; a.addEventListener('loadedmetadata', go, { once: true }); a.load(); }
  };

  const played = isSentByMe ? '#FFFFFF' : '#7C3AED';
  const rest = isSentByMe ? 'rgba(255,255,255,0.45)' : 'rgba(107,90,72,0.35)';
  const dot = isSentByMe ? '#F7C85C' : '#7C3AED';
  const sub = isSentByMe ? 'text-[#FAF8FD]/85' : 'text-[#6B5A48] dark:text-[#B8A992]';

  return (
    <div className="flex items-center gap-2 w-[min(64vw,280px)] max-w-full">
      {audioUrl && <audio ref={audioRef} src={audioUrl} preload="none" />}
      <button
        type="button"
        onClick={togglePlay}
        disabled={!audioUrl}
        aria-label={!audioUrl ? t('voice.unavailable') : (isPlaying ? t('voice.pause') : t('voice.play'))}
        title={!audioUrl ? t('voice.unavailable') : (isPlaying ? t('voice.pause') : t('voice.play'))}
        className={`w-10 h-10 shrink-0 flex items-center justify-center active:scale-95 transition-transform ${!audioUrl ? 'opacity-40 cursor-not-allowed' : ''}`}
      >
        {isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current ms-0.5" />}
      </button>

      <div className="flex-1 min-w-0">
        {/* Onde : appui pour se placer dans la note. */}
        <div className="relative h-8 flex items-center gap-[2px] cursor-pointer overflow-hidden" onClick={seek} role="presentation">
          {bars.map((v, i) => (
            <span key={i} className="flex-1 rounded-full" style={{ height: `${Math.round(v * 26)}px`, minHeight: 3, backgroundColor: i / BARS <= progress ? played : rest }} />
          ))}
          <span className="absolute w-3.5 h-3.5 rounded-full shadow pointer-events-none" style={{ left: `calc(${progress} * (100% - 14px))`, backgroundColor: dot }} />
        </div>
        <div className={`mt-0.5 flex items-center justify-between text-[11px] font-semibold select-none ${sub}`}>
          <span>{!audioUrl ? t('voice.unavailableShort') : (isPlaying || elapsed > 0 ? fmt(elapsed) : durationStr)}</span>
          {footer}
        </div>
      </div>

      {avatar !== undefined && (
        <span className="relative shrink-0">
          {avatar && !avatarFailed
            ? <img src={avatar} alt="" className="w-12 h-12 rounded-full object-cover" referrerPolicy="no-referrer" onError={() => setAvatarFailed(true)} />
            : <span className="w-12 h-12 rounded-full bg-[#EBE4FB] block" />}
          <Mic className={`absolute -bottom-0.5 -start-1 w-4 h-4 ${isSentByMe ? 'text-[#F7C85C]' : 'text-[#7C3AED]'}`} aria-hidden />
        </span>
      )}
    </div>
  );
}

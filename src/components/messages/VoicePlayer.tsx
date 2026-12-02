import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Play } from 'lucide-react';

// Interactive soundwave visual playback player mockup
export default function VoicePlayerMockup({ durationStr, isSentByMe, audioUrl }: { durationStr: string; isSentByMe: boolean; audioUrl?: string }) {
  const { t } = useTranslation('messages');
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const progressRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Lecture RÉELLE quand une URL est disponible (notes vocales récentes).
  useEffect(() => {
    if (!audioUrl) return;
    const a = audioRef.current;
    if (!a) return;
    const onTime = () => setProgress(a.duration ? (a.currentTime / a.duration) * 100 : 0);
    const onEnd = () => { setIsPlaying(false); setProgress(0); };
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('ended', onEnd);
    return () => { a.removeEventListener('timeupdate', onTime); a.removeEventListener('ended', onEnd); };
  }, [audioUrl]);

  const togglePlay = () => {
    // Pas d'URL audio (anciennes notes heritees) : on NE SIMULE PLUS une fausse
    // lecture. Le bouton est inactif et la note est clairement « indisponible ».
    if (!audioUrl) return;
    const a = audioRef.current;
    if (!a) return;
    if (isPlaying) { a.pause(); setIsPlaying(false); }
    else { a.play().then(() => setIsPlaying(true)).catch(() => {}); }
  };

  return (
    <div className="flex items-center space-x-3 py-1 px-1">
      {audioUrl && <audio ref={audioRef} src={audioUrl} preload="none" />}
      <button
        type="button"
        onClick={togglePlay}
        disabled={!audioUrl}
        className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-95 shrink-0 ${!audioUrl ? 'opacity-40 cursor-not-allowed' : ''} ${
          isSentByMe
            ? 'bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3]'
            : 'bg-[#7C3AED] text-[#FAF8FD] border border-[#ECE7F3]'
        }`}
        title={!audioUrl ? t('voice.unavailable') : (isPlaying ? t('voice.pause') : t('voice.play'))}
      >
        {isPlaying ? (
          <span className="flex space-x-0.75 items-center justify-center">
            <span className="w-1 h-3.5 bg-current animate-pulse"></span>
            <span className="w-1 h-3.5 bg-current animate-pulse delay-75"></span>
          </span>
         ) : (
          <Play className="w-3 h-3 fill-current ms-0.5" />
        )}
      </button>

      {/* Waveform representation */}
      <div className="flex-1 min-w-0">
        <div className="flex items-end space-x-0.5 h-6 w-28 sm:w-36 md:w-44 mb-0.5">
          {[12, 18, 8, 22, 14, 25, 10, 16, 28, 12, 20, 8, 15, 24, 18, 10, 22, 14, 26, 8, 16, 12].map((height, idx) => {
            const hasPassed = (idx / 22) * 100 <= progress;
            return (
              <span 
                key={idx} 
                className="w-0.75 rounded-t-full transition-colors duration-200"
                style={{ 
                  height: `${height}px`,
                  backgroundColor: hasPassed 
                    ? (isSentByMe ? '#EBE4FB' : '#7C3AED') 
                    : (isSentByMe ? 'rgba(251,247,239,0.35)' : 'rgba(107,90,72,0.3)')
                }}
              ></span>
            );
          })}
        </div>
        <div className={`text-[11px] font-semibold select-none ${isSentByMe ? 'text-[#FAF8FD]/85' : 'text-[#6B5A48] dark:text-[#B8A992]'}`}>
          {!audioUrl ? t('voice.unavailableShort') : (isPlaying ? t('voice.playing') : t('voice.duration', { duration: durationStr }))}
        </div>
      </div>
    </div>
  );
}

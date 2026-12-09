import React, { useEffect, useRef, useState } from 'react';
import { isVideoBannerUrl, parseBannerUrl, stillImageUrl, videoPosterUrl, type BannerFraming } from '../../utils/profileBanner';

interface Props {
  /** URL stockée (avec cadrage éventuel en fragment). */
  url: string;
  alt: string;
  onError: () => void;
  /** Cadrage imposé (éditeur de cadrage) au lieu de celui de l'URL. */
  framingOverride?: BannerFraming;
  /** Aperçu local (blob:) d'une vidéo : l'URL ne permet pas de le deviner. */
  forceVideo?: boolean;
}

function prefersStill(): boolean {
  if (typeof window === 'undefined') return false;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return reduced || conn?.saveData === true;
}

/** Style commun : couvre le cadre 5:2 puis applique point focal + zoom. */
export function framingStyle(f: BannerFraming): React.CSSProperties {
  const pos = `${f.fx}% ${f.fy}%`;
  return { objectFit: 'cover', objectPosition: pos, transform: f.z !== 1 ? `scale(${f.z})` : undefined, transformOrigin: pos };
}

/**
 * Média de bannière de profil (image fixe, GIF/WebP animé ou vidéo courte).
 * Même rendu partout ; respecte mouvement réduit / économiseur de données,
 * se met en pause hors écran ou app en arrière-plan.
 */
export default function BannerMedia({ url, alt, onError, framingOverride, forceVideo = false }: Props) {
  const { src, framing } = parseBannerUrl(url);
  const f = framingOverride ?? framing;
  const isVideo = forceVideo || isVideoBannerUrl(src);
  const [still] = useState(() => !forceVideo && prefersStill());
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => setVideoFailed(false), [src]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || still) return;
    let visible = true;
    const sync = () => {
      if (visible && document.visibilityState === 'visible') v.play().catch(() => undefined);
      else v.pause();
    };
    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); })
      : null;
    io?.observe(v);
    document.addEventListener('visibilitychange', sync);
    return () => { io?.disconnect(); document.removeEventListener('visibilitychange', sync); };
  }, [src, still, videoFailed]);

  const cls = 'absolute inset-0 h-full w-full';
  if (isVideo) {
    const poster = videoPosterUrl(src);
    if (still || videoFailed) {
      return poster
        ? <img src={poster} alt={alt} className={cls} style={framingStyle(f)} onError={onError} />
        : <div aria-label={alt} role="img" className={`${cls} bg-[#EBE4FB] dark:bg-[#1E1814]`} />;
    }
    return (
      <video
        ref={videoRef}
        src={src}
        poster={poster || undefined}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-label={alt}
        className={cls}
        style={framingStyle(f)}
        onError={() => setVideoFailed(true)}
      />
    );
  }
  return <img src={still ? stillImageUrl(src) : src} alt={alt} className={cls} style={framingStyle(f)} onError={onError} />;
}

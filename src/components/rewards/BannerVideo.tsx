/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Video d'ambiance d'une banniere (boucle muette). Ne joue que lorsqu'elle est
 * visible ; image fixe si l'utilisateur a reduit les animations.
 */

import { useEffect, useRef, useState } from 'react';

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function BannerVideo({ id }: { id: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [still] = useState(reducedMotion);
  useEffect(() => {
    const v = ref.current;
    if (!v || still) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => { /* lecture auto refusee : image fixe */ });
      else v.pause();
    });
    io.observe(v);
    return () => io.disconnect();
  }, [id, still]);
  const cls = 'absolute inset-0 -z-20 h-full w-full object-cover';
  if (still) return <img src={`/banners/${id}.jpg`} alt="" aria-hidden className={cls} />;
  return (
    <video
      ref={ref}
      className={cls}
      src={`/banners/${id}.mp4`}
      poster={`/banners/${id}.jpg`}
      muted
      loop
      playsInline
      preload="metadata"
      aria-hidden
    />
  );
}

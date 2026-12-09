/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Petite animation Lottie (emoji anime Noto, CC BY 4.0) chargee a la demande.
 * Le lecteur lottie est importe paresseusement ; l'animation ne joue que si
 * elle est visible et que l'utilisateur n'a pas reduit les animations.
 */

import { useEffect, useRef } from 'react';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function LottieIcon({ code, className = '' }: { code: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let anim: { destroy: () => void; play: () => void; pause: () => void; goToAndStop: (v: number, f?: boolean) => void } | null = null;
    let observer: IntersectionObserver | null = null;
    let cancelled = false;
    import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
      if (cancelled || !ref.current) return;
      const reduce = prefersReducedMotion();
      anim = lottie.loadAnimation({
        container: el,
        renderer: 'svg',
        loop: !reduce,
        autoplay: false,
        path: `/banners/${code}.json`,
      });
      if (reduce) { anim.goToAndStop(0, true); return; }
      observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) anim?.play(); else anim?.pause(); });
      observer.observe(el);
    }).catch(() => { /* animation indisponible : rien a afficher */ });
    return () => { cancelled = true; observer?.disconnect(); anim?.destroy(); };
  }, [code]);
  return <div ref={ref} aria-hidden className={className} />;
}

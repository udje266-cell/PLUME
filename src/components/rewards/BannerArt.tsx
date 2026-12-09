/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dessin anime d'une banniere (SVG statique de bannerScenes). Les animations
 * sont mises en pause quand la banniere sort de l'ecran.
 */

import { useEffect, useRef } from 'react';
import { BANNER_SCENES } from '../../utils/bannerScenes';

export default function BannerArt({ id }: { id: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => el.classList.toggle('is-paused', !e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [id]);
  const scene = BANNER_SCENES[id];
  if (!scene) return null;
  return (
    <svg
      ref={ref}
      className="plume-banner-art"
      viewBox="0 0 600 230"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      // Contenu statique defini dans le code (aucune donnee externe).
      dangerouslySetInnerHTML={{ __html: scene }}
    />
  );
}

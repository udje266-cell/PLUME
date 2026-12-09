/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cadre d'un commentaire : BANNIERE animee choisie par son auteur — une scene
 * dessinee et animee qui remplit toute la carte, sous un voile sombre pour
 * garder le texte lisible — ou le style par defaut.
 */

import type React from 'react';
import { commentBannerById } from '../../utils/commentBanners';
import BannerArt from './BannerArt';

interface Props {
  bannerId?: string | null;
  className: string;
  /** Classes de fond/bordure par defaut (sans banniere). */
  plainClassName: string;
  children: React.ReactNode;
}

export default function CommentBannerFrame({ bannerId, className, plainClassName, children }: Props) {
  const banner = commentBannerById(bannerId);
  if (!banner) return <div className={`${className} ${plainClassName}`}>{children}</div>;
  // L'espacement vertical (space-y-*) s'applique au CONTENU, jamais au fond :
  // sinon le dessin et le voile sont decales et laissent une bande en bas.
  const spacing = (className.match(/(^|\s)space-y-\S+/g) || []).join(' ');
  const outer = className.replace(/(^|\s)space-y-\S+/g, ' ');
  return (
    <div className={`${outer} relative overflow-hidden isolate border-[1.5px] border-white/10 shadow-[0_4px_18px_rgba(20,16,13,0.25)]`}>
      <BannerArt id={banner.id} />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-black/45 via-black/25 to-black/55" />
      <div className={`relative plume-banner-content ${spacing}`}>{children}</div>
    </div>
  );
}

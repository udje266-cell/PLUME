/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cadre d'un commentaire : BANNIERE animee choisie par son auteur — une video
 * d'ambiance en boucle qui remplit toute la carte, sous un voile sombre pour
 * garder le texte lisible — ou le style par defaut.
 */

import type React from 'react';
import { commentBannerById } from '../../utils/commentBanners';
import BannerVideo from './BannerVideo';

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
  return (
    <div className={`${className} relative overflow-hidden isolate border-[1.5px] border-white/10 shadow-[0_4px_18px_rgba(20,16,13,0.25)]`}>
      <BannerVideo id={banner.id} />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-black/45 via-black/25 to-black/55" />
      <div className="relative plume-banner-content">{children}</div>
    </div>
  );
}

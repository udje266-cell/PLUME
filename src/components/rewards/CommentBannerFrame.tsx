/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cadre d'un commentaire : banniere animee choisie par son auteur (degrade +
 * animation dans le coin) ou style par defaut.
 */

import type React from 'react';
import { commentBannerById } from '../../utils/commentBanners';
import LottieIcon from './LottieIcon';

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
    <div className={`${className} relative overflow-hidden bg-gradient-to-br ${banner.gradient} border-[1.5px] border-[#D7C9F7] dark:border-[#3A2F27]`}>
      <LottieIcon code={banner.lottie} className="pointer-events-none absolute -top-1 end-1 w-12 h-12 opacity-90" />
      <div className="relative pe-11">{children}</div>
    </div>
  );
}

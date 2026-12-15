/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cadre de profil (boutique) autour de N'IMPORTE QUELLE photo d'un membre :
 * accueil, messages, menus, fiches... Il suffit d'envelopper la photo
 * existante. Le cadre equipe est lu dans le cache partage des cosmetiques
 * (une seule requete par membre, comme pour la couleur du pseudo).
 */

import type { ReactNode } from 'react';
import { useCosmetics } from '../utils/legendFlair';
import { AvatarFrame, framePhotoScale } from './shop/CosmeticArt';

interface Props {
  userId: string | null | undefined;
  children: ReactNode;
  /** Classes du conteneur (taille, marges...). */
  className?: string;
}

export default function UserFrame({ userId, children, className = '' }: Props) {
  const { frame } = useCosmetics(userId);
  if (!frame) return <>{children}</>;
  // Taille de la photo, jamais etiree par le parent (ligne flex en `stretch`,
  // comme dans les notifications) : sinon le cadre devient ovale.
  const fit = `${/(^|\s)h-/.test(className) ? '' : 'h-fit'} ${/(^|\s)w-/.test(className) ? '' : 'w-fit'}`;
  return (
    <span className={`relative inline-flex shrink-0 rounded-full ${fit} ${className}`} data-user-frame={frame}>
      <span className="flex h-full w-full rounded-full" style={{ transform: `scale(${framePhotoScale(frame)})` }}>{children}</span>
      <AvatarFrame frame={frame} />
    </span>
  );
}

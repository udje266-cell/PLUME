/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pseudo d'un membre, en OR anime s'il detient une legende et a laisse
 * l'effet active (Parametres > Recompenses). Sinon : la classe normale.
 */

import { useCosmetics } from '../utils/legendFlair';
import { NAME_COLOR_CLASS } from './shop/CosmeticArt';

interface LegendNameProps {
  userId: string | null | undefined;
  name: string;
  /** Classes du nom quand il n'est PAS en or (couleur normale incluse). */
  className?: string;
  /** Classes communes (taille, police...) appliquees dans les deux cas. */
  baseClassName?: string;
}

export default function LegendName({ userId, name, className = '', baseClassName = '' }: LegendNameProps) {
  // Or des legendes en priorite, sinon la couleur achetee en boutique.
  const c = useCosmetics(userId);
  const color = c.flair ? 'plume-legend-name' : (c.nameColor && NAME_COLOR_CLASS[c.nameColor]) || className;
  return <span className={`${baseClassName} ${color}`}>{name}</span>;
}

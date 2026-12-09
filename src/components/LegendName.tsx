/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pseudo d'un membre, en OR anime s'il detient une legende et a laisse
 * l'effet active (Parametres > Recompenses). Sinon : la classe normale.
 */

import { useLegendFlair } from '../utils/legendFlair';

interface LegendNameProps {
  userId: string | null | undefined;
  name: string;
  /** Classes du nom quand il n'est PAS en or (couleur normale incluse). */
  className?: string;
  /** Classes communes (taille, police...) appliquees dans les deux cas. */
  baseClassName?: string;
}

export default function LegendName({ userId, name, className = '', baseClassName = '' }: LegendNameProps) {
  const flair = useLegendFlair(userId);
  return <span className={`${baseClassName} ${flair ? 'plume-legend-name' : className}`}>{name}</span>;
}

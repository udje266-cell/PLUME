/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Chargement aux couleurs de PLUME : une plume qui ecrit une ligne d'encre
 * violette, puis des cartes « squelette » au reflet lavande.
 */

interface PlumeLoaderProps {
  label: string;
  /** Affiche aussi des cartes fantomes (listes, accueil). */
  cards?: boolean;
}

export default function PlumeLoader({ label, cards = false }: PlumeLoaderProps) {
  return (
    <div role="status" aria-live="polite" aria-label={label} className="flex flex-col items-center gap-5 py-16 px-4 w-full">
      <svg viewBox="0 0 160 70" className="w-40 h-[70px]" aria-hidden="true">
        <path className="plume-loader-ink" d="M10 52 C30 30 42 62 60 44 S90 30 104 48 S130 56 150 40" fill="none" stroke="#B9A2F1" strokeWidth="4" strokeLinecap="round" />
        <g className="plume-loader-quill">
          <path d="M0 0 L-34 -40" stroke="#5626A8" strokeWidth="2.5" />
          <path d="M-8 -10 Q-22 -46 -44 -56 Q-40 -30 -14 -6Z" fill="#7C3AED" />
          <path d="M-12 -12 Q-24 -36 -38 -46" stroke="#EBE4FB" strokeWidth="1.5" fill="none" />
        </g>
      </svg>
      <p className="plume-hand text-[20px] text-[#7C3AED] dark:text-[#B9A2F1]">{label}</p>
      {cards && (
        <div className="w-full max-w-3xl grid grid-cols-3 gap-3" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2">
              <div className="plume-skeleton aspect-[2/3] rounded-2xl" />
              <div className="plume-skeleton h-3 rounded-full w-4/5" />
              <div className="plume-skeleton h-3 rounded-full w-1/2" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

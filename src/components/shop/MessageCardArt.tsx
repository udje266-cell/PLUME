/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * CARTES DE MESSAGE (boutique) : decor pose derriere le nom d'un membre, tel
 * que les AUTRES le voient (liste des discussions, en-tete de conversation).
 * Facon « plaque de nom » : une teinte legere sur toute la ligne et un dessin
 * anime sur la droite, qui s'efface vers la gauche pour laisser le nom lisible.
 * Dessins statiques definis ici, aucune donnee externe.
 */

import { useCosmetics } from '../../utils/legendFlair';

const around = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');

/** Dessins (viewBox 0 0 200 80), poses a droite de la ligne. */
export const MESSAGE_CARD_ART: Record<string, string> = {
  card_ink:
    `<path d="M150 70 Q170 30 196 6 Q184 34 160 58 Z" fill="#E8B23A" opacity=".9"/>`
    + `<path d="M150 70 L162 52" stroke="#3B1A78" stroke-width="1.5"/>`
    + around(5, (i) => `<circle cx="${70 + i * 18}" cy="${58 - (i % 2) * 14}" r="${3 + (i % 3)}" fill="#7C3AED" class="plume-mcard-drop" style="animation-delay:${-i * 0.6}s"/>`),
  card_moon:
    `<path d="M168 14 A24 24 0 1 0 186 58 A19 19 0 1 1 168 14 Z" fill="#FDE68A"/>`
    + around(7, (i) => `<circle cx="${60 + i * 19}" cy="${12 + ((i * 23) % 56)}" r="${1.4 + (i % 2)}" fill="#FFFFFF" class="plume-twinkle" style="animation-delay:${-i * 0.4}s"/>`),
  card_pages:
    around(4, (i) => `<g class="plume-mcard-float" style="animation-delay:${-i * 1.1}s"><rect x="${88 + i * 26}" y="${14 + (i % 2) * 26}" width="20" height="26" rx="2" fill="#FFF8EA" stroke="#C9A36B" stroke-width="1.2" transform="rotate(${-14 + i * 9} ${98 + i * 26} ${27 + (i % 2) * 26})"/><path d="M${92 + i * 26} ${22 + (i % 2) * 26} h12 M${92 + i * 26} ${27 + (i % 2) * 26} h12 M${92 + i * 26} ${32 + (i % 2) * 26} h8" stroke="#C9A36B" stroke-width="1" transform="rotate(${-14 + i * 9} ${98 + i * 26} ${27 + (i % 2) * 26})"/></g>`),
  card_candle:
    `<circle cx="172" cy="30" r="26" fill="#FDBA74" opacity=".35" class="plume-mcard-glow"/>`
    + `<rect x="164" y="40" width="16" height="36" rx="3" fill="#FFF1D6" stroke="#E8B23A" stroke-width="1.2"/>`
    + `<path d="M172 18 Q180 30 172 38 Q164 30 172 18 Z" fill="#F97316" class="plume-mcard-flicker"/>`
    + `<path d="M172 25 Q176 31 172 36 Q168 31 172 25 Z" fill="#FDE68A" class="plume-mcard-flicker"/>`,
  card_herb:
    around(6, (i) => `<ellipse cx="${100 + i * 16}" cy="${30 + (i % 2) * 22}" rx="9" ry="4.5" fill="${i % 2 ? '#48BB78' : '#2F855A'}" transform="rotate(${-30 + i * 14} ${100 + i * 16} ${30 + (i % 2) * 22})" class="plume-mcard-sway" style="animation-delay:${-i * 0.5}s"/>`)
    + `<path d="M94 70 Q140 40 198 30" fill="none" stroke="#2F855A" stroke-width="1.6"/>`,
  card_grimoire:
    `<rect x="4" y="4" width="192" height="72" rx="10" fill="none" stroke="#E8B23A" stroke-width="1.5" opacity=".75"/>`
    + `<path d="M150 22 l8 18 l-8 18 l-8 -18 Z" fill="#E8B23A"/><circle cx="150" cy="40" r="3" fill="#7C3AED"/>`
    + `<path d="M120 40 h20 M160 40 h30" stroke="#E8B23A" stroke-width="1.2"/>`,
  card_phoenix:
    `<path d="M150 66 Q160 40 186 26 Q176 46 196 44 Q174 58 150 66 Z" fill="#F97316"/>`
    + `<path d="M150 66 Q150 40 166 14 Q164 40 176 34 Q164 56 150 66 Z" fill="#FBBF24"/>`
    + around(6, (i) => `<circle cx="${96 + i * 14}" cy="72" r="1.8" fill="#FDE68A" class="plume-mcard-ember" style="animation-delay:${-i * 0.45}s"/>`),
  card_celestial:
    `<path d="M70 20 L104 36 L132 18 L166 44 L190 26" fill="none" stroke="#C4B5FD" stroke-width="1" opacity=".8"/>`
    + around(5, (i) => `<circle cx="${[70, 104, 132, 166, 190][i]}" cy="${[20, 36, 18, 44, 26][i]}" r="2.6" fill="#FFFFFF" class="plume-twinkle" style="animation-delay:${-i * 0.5}s"/>`)
    + around(6, (i) => `<circle cx="${80 + i * 20}" cy="${60 + (i % 2) * 10}" r="1" fill="#E9D5FF"/>`),
};

/** Les cartes connues (un id inconnu n'affiche rien). */
export function isMessageCard(id: string | null | undefined): id is string {
  return !!id && id in MESSAGE_CARD_ART;
}

/**
 * Decor d'une carte de message, a placer dans un parent `relative isolate
 * overflow-hidden` : il se met en fond (-z-10) et ne capte aucun toucher.
 */
export function MessageCardBackdrop({ card }: { card: string | null | undefined }) {
  if (!isMessageCard(card)) return null;
  return (
    <span aria-hidden="true" data-message-card={card} className={`plume-mcard plume-mcard-${card.replace('card_', '')} pointer-events-none absolute inset-0 -z-10 overflow-hidden`}>
      <svg
        viewBox="0 0 200 80"
        preserveAspectRatio="xMaxYMid meet"
        className="plume-mcard-art absolute inset-y-0 end-0 h-full w-[70%]"
        // Dessin statique defini ci-dessus.
        dangerouslySetInnerHTML={{ __html: MESSAGE_CARD_ART[card] }}
      />
    </span>
  );
}

/** Carte de message EQUIPEE par un membre (lue dans le cache des cosmetiques). */
export function UserMessageCard({ userId }: { userId: string | null | undefined }) {
  const { messageCard } = useCosmetics(userId);
  return <MessageCardBackdrop card={messageCard} />;
}

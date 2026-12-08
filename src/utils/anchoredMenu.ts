/** Placement d'un menu flottant ancre a un bouton (menu contextuel mobile). */
export interface AnchorRect { top: number; bottom: number; left: number; right: number }
export interface MenuPlacement { top: number; left: number }

/** Marge minimale entre le menu et les bords de l'ecran. */
export const MENU_EDGE_GAP = 8;
/** Ecart vertical entre le bouton et le menu. */
export const MENU_ANCHOR_GAP = 4;

/**
 * Aligne le menu sur le bord « fin » du bouton (droite en LTR, gauche en RTL),
 * l'ouvre sous le bouton (au-dessus s'il deborde en bas) et le garde dans l'ecran.
 */
export function placeAnchoredMenu(
  anchor: AnchorRect,
  menu: { width: number; height: number },
  viewport: { width: number; height: number },
  isRtl: boolean,
): MenuPlacement {
  const maxLeft = Math.max(MENU_EDGE_GAP, viewport.width - menu.width - MENU_EDGE_GAP);
  const preferredLeft = isRtl ? anchor.left : anchor.right - menu.width;
  const left = Math.min(maxLeft, Math.max(MENU_EDGE_GAP, preferredLeft));
  const below = anchor.bottom + MENU_ANCHOR_GAP;
  const fitsBelow = below + menu.height <= viewport.height - MENU_EDGE_GAP;
  const above = anchor.top - MENU_ANCHOR_GAP - menu.height;
  const top = fitsBelow || above < MENU_EDGE_GAP
    ? Math.max(MENU_EDGE_GAP, Math.min(below, viewport.height - menu.height - MENU_EDGE_GAP))
    : above;
  return { top, left };
}

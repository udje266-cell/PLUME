import { describe, expect, it } from 'vitest';
import { MENU_EDGE_GAP, placeAnchoredMenu } from './anchoredMenu';

const viewport = { width: 390, height: 844 };
const menu = { width: 200, height: 180 };

describe('placeAnchoredMenu', () => {
  it('ouvre sous le bouton, aligne sur son bord droit (LTR)', () => {
    const pos = placeAnchoredMenu({ top: 100, bottom: 144, left: 330, right: 374 }, menu, viewport, false);
    expect(pos).toEqual({ top: 148, left: 174 });
  });

  it('ouvre au-dessus quand le bas de l\'ecran est trop proche', () => {
    const pos = placeAnchoredMenu({ top: 760, bottom: 804, left: 330, right: 374 }, menu, viewport, false);
    expect(pos.top).toBe(760 - 4 - 180);
  });

  it('reste dans l\'ecran en RTL pres du bord droit', () => {
    const pos = placeAnchoredMenu({ top: 100, bottom: 144, left: 330, right: 374 }, menu, viewport, true);
    expect(pos.left).toBe(390 - 200 - MENU_EDGE_GAP);
  });

  it('ne sort pas par la gauche', () => {
    const pos = placeAnchoredMenu({ top: 100, bottom: 144, left: 0, right: 44 }, menu, viewport, false);
    expect(pos.left).toBe(MENU_EDGE_GAP);
  });
});

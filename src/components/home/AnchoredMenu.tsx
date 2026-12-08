import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { placeAnchoredMenu, type MenuPlacement } from '../../utils/anchoredMenu';

type Props = {
  anchor: HTMLElement;
  label: string;
  onClose: () => void;
  children: ReactNode;
};

/**
 * Menu contextuel FLOTTANT (portail vers body) ancre a un bouton : ne pousse
 * pas la mise en page, se ferme au toucher exterieur, a Echap, au defilement
 * et au redimensionnement ; reste dans l'ecran (bords, RTL).
 */
export function AnchoredMenu({ anchor, label, onClose, children }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<MenuPlacement | null>(null);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = anchor.getBoundingClientRect();
    const isRtl = getComputedStyle(anchor).direction === 'rtl';
    setPos(placeAnchoredMenu(rect, { width: el.offsetWidth, height: el.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }, isRtl));
  }, [anchor]);

  useEffect(() => {
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || anchor.contains(target)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); anchor.focus(); }
    };
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      onClose();
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={label}
      style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? 'visible' : 'hidden' }}
      className="fixed z-[1000] min-w-[200px] max-w-[calc(100vw-16px)] rounded-[16px] border border-[#ECE7F3] bg-white p-1.5 text-[13px] text-[#241A14] shadow-[0_12px_32px_rgba(36,26,20,.22)] dark:border-[#3A2F27] dark:bg-[#1E1814] dark:text-[#F1E8DA]"
    >
      {children}
    </div>,
    document.body,
  );
}

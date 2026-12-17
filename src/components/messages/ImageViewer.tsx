/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Visionneuse plein ecran des photos envoyees en message : l'image s'ouvre
 * DANS PLUME (plus de renvoi vers le navigateur). Double appui pour zoomer,
 * glisser pour se deplacer, bouton retour / Echap / appui sur le fond pour fermer.
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X, ZoomIn, ZoomOut } from 'lucide-react';
import { useAndroidBack } from '../../utils/backButton';

const ZOOM = 2.5;

export default function ImageViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const { t } = useTranslation('messages');
  const [zoomed, setZoomed] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const lastTap = useRef(0);

  useAndroidBack(() => { onClose(); return true; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const toggleZoom = () => { setZoomed((z) => !z); setOffset({ x: 0, y: 0 }); };

  const onPointerDown = (e: React.PointerEvent) => {
    const now = Date.now();
    if (now - lastTap.current < 300) { toggleZoom(); lastTap.current = 0; return; }
    lastTap.current = now;
    if (zoomed) { drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y }; (e.target as Element).setPointerCapture?.(e.pointerId); }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    setOffset({ x: d.ox + (e.clientX - d.x), y: d.oy + (e.clientY - d.y) });
  };
  const onPointerUp = () => { drag.current = null; };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      data-testid="image-viewer"
      className="fixed inset-0 z-[2147483200] bg-black flex items-center justify-center select-none"
      onClick={(e) => { if (e.target === e.currentTarget && !zoomed) onClose(); }}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="max-w-full max-h-full object-contain transition-transform duration-200 touch-none"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoomed ? ZOOM : 1})`, cursor: zoomed ? 'grab' : 'zoom-in' }}
      />
      <div className="absolute top-0 inset-x-0 flex justify-end gap-2 p-3" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <button type="button" onClick={toggleZoom} aria-label={zoomed ? t('viewer.zoomOut') : t('viewer.zoomIn')} className="w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center">
          {zoomed ? <ZoomOut className="w-5 h-5" aria-hidden /> : <ZoomIn className="w-5 h-5" aria-hidden />}
        </button>
        <button type="button" onClick={onClose} aria-label={t('viewer.close')} className="w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center">
          <X className="w-5 h-5" aria-hidden />
        </button>
      </div>
    </div>,
    document.body,
  );
}

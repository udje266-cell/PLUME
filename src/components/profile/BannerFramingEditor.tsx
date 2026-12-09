import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import BannerMedia from './BannerMedia';
import { BANNER_ZOOM_MAX, BANNER_ZOOM_MIN, clampFraming, DEFAULT_FRAMING, type BannerFraming } from '../../utils/profileBanner';

type Props = {
  /** URL locale (blob:) de l'aperçu ; `isVideo` car un blob n'a pas d'extension. */
  previewUrl: string;
  isVideo: boolean;
  isUploading: boolean;
  progress: number;
  onCancel: () => void;
  onConfirm: (framing: BannerFraming) => void;
};

/**
 * CADRAGE d'une bannière animée : même fenêtre 5:2 et même rendu
 * (BannerMedia) que l'affichage final — glisser pour déplacer, curseur
 * pour zoomer. Le fichier n'est pas modifié (l'animation est conservée).
 */
export default function BannerFramingEditor({ previewUrl, isVideo, isUploading, progress, onCancel, onConfirm }: Props) {
  const { t } = useTranslation('profile');
  const [framing, setFraming] = useState<BannerFraming>(DEFAULT_FRAMING);
  const drag = useRef<{ x: number; y: number; f: BannerFraming; w: number; h: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, f: framing, w: r.width, h: r.height };
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    // Glisser vers la droite montre la partie gauche du média (position ↓).
    setFraming(clampFraming({
      ...d.f,
      fx: d.f.fx - ((e.clientX - d.x) / d.w) * 100,
      fy: d.f.fy - ((e.clientY - d.y) / d.h) * 100,
    }));
  };
  const handlePointerUp = () => { drag.current = null; };
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] };
    const s = step[e.key];
    if (!s) return;
    e.preventDefault();
    setFraming((f) => clampFraming({ ...f, fx: f.fx + s[0], fy: f.fy + s[1] }));
  };

  return (
    <>
      <div
        role="application"
        tabIndex={0}
        aria-label={t('image.frameBannerHint')}
        className="relative aspect-[5/2] w-full cursor-grab touch-none overflow-hidden bg-black active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
      >
        <BannerMedia url={previewUrl} forceVideo={isVideo} alt={t('banner.alt')} onError={() => undefined} framingOverride={framing} />
      </div>
      <div className="p-5 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="banner-frame-zoom" className="text-[10px] font-black uppercase tracking-wider text-[#8A7A6A]">{t('image.zoom')}</label>
          <input
            id="banner-frame-zoom"
            type="range"
            min={BANNER_ZOOM_MIN}
            max={BANNER_ZOOM_MAX}
            step={0.05}
            value={framing.z}
            onChange={(e) => setFraming((f) => clampFraming({ ...f, z: Number(e.target.value) }))}
            className="w-full accent-[#7C3AED]"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={onCancel} disabled={isUploading} className="min-h-[44px] rounded-full bg-[#FBF7EF] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA] text-sm font-bold hover:bg-[#EFE6D6] transition disabled:opacity-50">
            {t('common:cancel')}
          </button>
          <button id="banner-frame-confirm" type="button" onClick={() => onConfirm(framing)} disabled={isUploading} className="min-h-[44px] rounded-full bg-[#9B78EA] border border-[#ECE7F3] text-[#241A14] text-sm font-extrabold transition hover:brightness-105 disabled:opacity-50">
            {isUploading ? `${t('image.sending')} ${progress}%` : t('image.confirm')}
          </button>
        </div>
      </div>
    </>
  );
}

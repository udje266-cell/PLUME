import React from 'react';
import { createPortal } from 'react-dom';
import Cropper from 'react-easy-crop';
import type { Area } from 'react-easy-crop';
import { useTranslation } from 'react-i18next';

export interface StickerCropModalProps {
  stickerCropSrc: string;
  stickerCrop: { x: number; y: number; };
  stickerZoom: number;
  setStickerCrop: React.Dispatch<React.SetStateAction<{ x: number; y: number; }>>;
  setStickerZoom: React.Dispatch<React.SetStateAction<number>>;
  setStickerCroppedPixels: React.Dispatch<React.SetStateAction<Area>>;
  setStickerCropSrc: React.Dispatch<React.SetStateAction<string>>;
  confirmStickerCrop: () => Promise<void>;
  uploadingSticker: boolean;
  stickerCroppedPixels: Area;
}

export default function StickerCropModal({ stickerCropSrc, stickerCrop, stickerZoom, setStickerCrop, setStickerZoom, setStickerCroppedPixels, setStickerCropSrc, confirmStickerCrop, uploadingSticker, stickerCroppedPixels }: StickerCropModalProps) {
  const { t } = useTranslation('messages');
  return (
    <>
      {/* MODALE : ROGNAGE DU STICKER (format carré) — rendue via un portail sur
          document.body afin qu'aucun parent (transform/overflow d'une vue
          animée) ne puisse rogner la modale ni masquer ses boutons. */}
      {stickerCropSrc && createPortal(
        <div className="fixed inset-0 bg-black/80 z-[2147483000] flex flex-col p-4 animate-fade-in" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))', paddingTop: 'calc(1rem + env(safe-area-inset-top))' }}>
          <div className="flex-1 min-h-0 relative max-w-md w-full mx-auto rounded-2xl overflow-hidden bg-[#14100D]">
            <Cropper
              image={stickerCropSrc}
              crop={stickerCrop}
              zoom={stickerZoom}
              aspect={1}
              cropShape="rect"
              showGrid={false}
              onCropChange={setStickerCrop}
              onZoomChange={setStickerZoom}
              onCropComplete={(_, pixels) => setStickerCroppedPixels(pixels)}
            />
          </div>
          <div className="max-w-md w-full mx-auto mt-3 space-y-3 shrink-0">
            <input
              type="range" min={1} max={3} step={0.01}
              value={stickerZoom}
              onChange={(e) => setStickerZoom(Number(e.target.value))}
              className="w-full accent-[#7C3AED]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStickerCropSrc(null)}
                className="flex-1 py-3 rounded-xl bg-[#3A2F27] text-white font-bold text-xs"
              >
                {t('common:cancel')}
              </button>
              <button
                type="button"
                onClick={confirmStickerCrop}
                disabled={uploadingSticker || !stickerCroppedPixels}
                className="flex-1 min-h-[44px] rounded-full bg-[#9B78EA] border border-[#ECE7F3] disabled:opacity-50 text-[#241A14] font-extrabold text-sm"
              >
                {uploadingSticker ? t('sticker.creating') : t('sticker.create')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

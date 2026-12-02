import React from 'react';
import { createPortal } from 'react-dom';
import Cropper from 'react-easy-crop';
import type { Area } from 'react-easy-crop';
import { useTranslation } from 'react-i18next';

export interface VideoStickerModalProps {
  videoStickerSrc: string;
  MAX_STICKER_CLIP: number;
  videoStickerPoster: string;
  videoStickerCrop: { x: number; y: number; };
  videoStickerZoom: number;
  setVideoStickerCrop: React.Dispatch<React.SetStateAction<{ x: number; y: number; }>>;
  setVideoStickerZoom: React.Dispatch<React.SetStateAction<number>>;
  setVideoStickerCroppedPixels: React.Dispatch<React.SetStateAction<Area>>;
  trimPreviewRef: React.RefObject<HTMLVideoElement>;
  videoStickerDuration: number;
  videoTrimStart: number;
  videoTrimEnd: number;
  setVideoTrimStart: React.Dispatch<React.SetStateAction<number>>;
  setVideoTrimEnd: React.Dispatch<React.SetStateAction<number>>;
  cancelVideoSticker: () => void;
  processingVideoSticker: boolean;
  confirmVideoSticker: () => Promise<void>;
  videoStickerCroppedPixels: Area;
}

export default function VideoStickerModal({ videoStickerSrc, MAX_STICKER_CLIP, videoStickerPoster, videoStickerCrop, videoStickerZoom, setVideoStickerCrop, setVideoStickerZoom, setVideoStickerCroppedPixels, trimPreviewRef, videoStickerDuration, videoTrimStart, videoTrimEnd, setVideoTrimStart, setVideoTrimEnd, cancelVideoSticker, processingVideoSticker, confirmVideoSticker, videoStickerCroppedPixels }: VideoStickerModalProps) {
  const { t } = useTranslation('messages');
  return (
    <>
      {/* MODALE : STICKER VIDÉO — rognage carré (sur poster) + découpe début/fin. */}
      {videoStickerSrc && createPortal(
        <div className="fixed inset-0 bg-black/85 z-[2147483000] flex flex-col p-4 animate-fade-in" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))', paddingTop: 'calc(1rem + env(safe-area-inset-top))' }}>
          <div className="max-w-md w-full mx-auto flex-1 min-h-0 flex flex-col gap-3">
            <div className="flex items-center justify-between shrink-0">
              <span className="text-white font-bold text-xs">{t('sticker.videoTitle')}</span>
              <span className="text-[10px] text-[#8A7A68]">{t('sticker.videoHint', { max: MAX_STICKER_CLIP })}</span>
            </div>

            {/* Rognage carré sur l'image-poster (1re frame). */}
            <div className="flex-1 min-h-0 relative rounded-2xl overflow-hidden bg-[#14100D]">
              {videoStickerPoster ? (
                <Cropper
                  image={videoStickerPoster}
                  crop={videoStickerCrop}
                  zoom={videoStickerZoom}
                  aspect={1}
                  cropShape="rect"
                  showGrid={false}
                  onCropChange={setVideoStickerCrop}
                  onZoomChange={setVideoStickerZoom}
                  onCropComplete={(_, pixels) => setVideoStickerCroppedPixels(pixels)}
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-[#8A7A68] text-xs">{t('sticker.preparing')}</div>
              )}
            </div>

            {/* Aperçu animé de la découpe. */}
            <div className="shrink-0 flex items-center gap-3">
              <video
                ref={trimPreviewRef}
                src={videoStickerSrc}
                className="w-16 h-16 rounded-lg object-cover bg-black shrink-0"
                muted
                playsInline
              />
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[9px] text-[#8A7A68] w-10 shrink-0">{t('sticker.start')}</span>
                  <input
                    type="range" min={0} max={Math.max(0.1, videoStickerDuration)} step={0.1}
                    value={videoTrimStart}
                    onChange={(e) => {
                      const s = Math.min(Number(e.target.value), videoTrimEnd - 0.3);
                      setVideoTrimStart(Math.max(0, s));
                      if (videoTrimEnd - s > MAX_STICKER_CLIP) setVideoTrimEnd(s + MAX_STICKER_CLIP);
                    }}
                    className="flex-1 accent-[#7C3AED]"
                  />
                  <span className="text-[9px] font-mono text-[#B8A992] w-8 text-end">{videoTrimStart.toFixed(1)}s</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[9px] text-[#8A7A68] w-10 shrink-0">{t('sticker.end')}</span>
                  <input
                    type="range" min={0} max={Math.max(0.1, videoStickerDuration)} step={0.1}
                    value={videoTrimEnd}
                    onChange={(e) => {
                      let en = Math.max(Number(e.target.value), videoTrimStart + 0.3);
                      if (en - videoTrimStart > MAX_STICKER_CLIP) en = videoTrimStart + MAX_STICKER_CLIP;
                      setVideoTrimEnd(Math.min(videoStickerDuration || en, en));
                    }}
                    className="flex-1 accent-[#7C3AED]"
                  />
                  <span className="text-[9px] font-mono text-[#B8A992] w-8 text-end">{videoTrimEnd.toFixed(1)}s</span>
                </div>
              </div>
            </div>

            <div className="shrink-0 flex gap-2">
              <button
                type="button"
                onClick={cancelVideoSticker}
                disabled={processingVideoSticker}
                className="flex-1 py-3 rounded-xl bg-[#3A2F27] text-white font-bold text-xs disabled:opacity-50"
              >
                {t('common:cancel')}
              </button>
              <button
                type="button"
                onClick={confirmVideoSticker}
                disabled={processingVideoSticker || !videoStickerCroppedPixels}
                className="flex-1 min-h-[44px] rounded-full bg-[#9B78EA] border border-[#ECE7F3] disabled:opacity-50 text-[#241A14] font-extrabold text-sm"
              >
                {processingVideoSticker ? t('sticker.creating') : t('sticker.create')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

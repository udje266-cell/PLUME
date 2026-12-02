import { useState, useEffect, useRef } from 'react';
import type { Area } from 'react-easy-crop';
import { uploadImageToCloudinary, uploadVideoToCloudinary } from '../../../utils/uploadImage';
import { getCroppedImageFile } from '../../../utils/cropImage';
import { addCustomSticker, getCustomStickers, buildVideoStickerUrl } from '../../../utils/stickers';
import { useTranslation } from 'react-i18next';

// Creation de stickers perso (image rognee carree, ou video rognee + decoupee).
interface UseStickerStudioDeps {
  onSyncStickers?: (stickers: string[]) => void;
  setCustomStickers: (stickers: string[]) => void;
}

export function useStickerStudio({ onSyncStickers, setCustomStickers }: UseStickerStudioDeps) {
  const { t } = useTranslation('messages');
  const [uploadingSticker, setUploadingSticker] = useState(false);
  const stickerFileRef = useRef<HTMLInputElement>(null);
  // Rognage du sticker à créer (modale react-easy-crop, format carré).
  const [stickerCropSrc, setStickerCropSrc] = useState<string | null>(null);
  const [stickerCrop, setStickerCrop] = useState({ x: 0, y: 0 });
  const [stickerZoom, setStickerZoom] = useState(1);
  const [stickerCroppedPixels, setStickerCroppedPixels] = useState<Area | null>(null);
  // Sticker VIDÉO : rognage (carré, sur une image-poster) + découpe (début/fin).
  const videoStickerFileRef = useRef<HTMLInputElement>(null);
  const [videoStickerFile, setVideoStickerFile] = useState<File | null>(null);
  const [videoStickerSrc, setVideoStickerSrc] = useState<string | null>(null);
  const [videoStickerPoster, setVideoStickerPoster] = useState<string | null>(null);
  const [videoStickerDims, setVideoStickerDims] = useState<{ w: number; h: number } | null>(null);
  const [videoStickerCrop, setVideoStickerCrop] = useState({ x: 0, y: 0 });
  const [videoStickerZoom, setVideoStickerZoom] = useState(1);
  const [videoStickerCroppedPixels, setVideoStickerCroppedPixels] = useState<Area | null>(null);
  const [videoStickerDuration, setVideoStickerDuration] = useState(0);
  const [videoTrimStart, setVideoTrimStart] = useState(0);
  const [videoTrimEnd, setVideoTrimEnd] = useState(0);
  const [processingVideoSticker, setProcessingVideoSticker] = useState(false);
  const trimPreviewRef = useRef<HTMLVideoElement>(null);
  // Étape 1 : on charge l'image choisie et on ouvre la modale de rognage.
  const handleCreateSticker = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { alert(t('sticker.chooseImage')); return; }
    const reader = new FileReader();
    reader.onload = () => {
      setStickerCropSrc(reader.result as string);
      setStickerCrop({ x: 0, y: 0 });
      setStickerZoom(1);
      setStickerCroppedPixels(null);
    };
    reader.readAsDataURL(file);
    if (stickerFileRef.current) stickerFileRef.current.value = '';
  };

  // Étape 2 : on rogne (carré), on téléverse, et on enregistre le sticker.
  const confirmStickerCrop = async () => {
    if (!stickerCropSrc || !stickerCroppedPixels) return;
    setUploadingSticker(true);
    try {
      const cropped = await getCroppedImageFile(stickerCropSrc, stickerCroppedPixels, 'sticker.png', 'image/png');
      const url = await uploadImageToCloudinary(cropped);
      addCustomSticker(url);
      setCustomStickers(getCustomStickers()); onSyncStickers?.(getCustomStickers());
      setStickerCropSrc(null);
    } catch (e: any) {
      alert(e?.message || t('sticker.createFailed'));
    } finally {
      setUploadingSticker(false);
    }
  };

  // --- Sticker VIDÉO : étape 1 — charger la vidéo, lire sa durée et capturer
  // une image-poster (1re frame) pour le rognage carré. ---
  const MAX_STICKER_CLIP = 6; // durée max d'un sticker vidéo (s)
  const handleCreateVideoSticker = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('video/')) { alert(t('sticker.chooseVideo')); return; }
    if (file.size > 30 * 1024 * 1024) { alert(t('sticker.videoTooLarge')); return; }
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.src = url;
    v.onloadedmetadata = () => {
      const dur = isFinite(v.duration) ? v.duration : 0;
      setVideoStickerDims({ w: v.videoWidth, h: v.videoHeight });
      setVideoStickerDuration(dur);
      setVideoTrimStart(0);
      setVideoTrimEnd(Math.min(MAX_STICKER_CLIP, dur || MAX_STICKER_CLIP));
      // Capture la 1re frame comme poster pour le rognage.
      const grab = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = v.videoWidth; canvas.height = v.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) { ctx.drawImage(v, 0, 0); setVideoStickerPoster(canvas.toDataURL('image/jpeg', 0.85)); }
        } catch { /* CORS-safe : la vidéo est locale (objectURL) */ }
      };
      v.onseeked = grab;
      try { v.currentTime = Math.min(0.1, (dur || 1) / 2); } catch { grab(); }
    };
    setVideoStickerFile(file);
    setVideoStickerSrc(url);
    setVideoStickerCrop({ x: 0, y: 0 });
    setVideoStickerZoom(1);
    setVideoStickerCroppedPixels(null);
    setVideoStickerPoster(null);
    if (videoStickerFileRef.current) videoStickerFileRef.current.value = '';
  };

  const cancelVideoSticker = () => {
    if (videoStickerSrc) URL.revokeObjectURL(videoStickerSrc);
    setVideoStickerFile(null);
    setVideoStickerSrc(null);
    setVideoStickerPoster(null);
    setVideoStickerDims(null);
    setVideoStickerCroppedPixels(null);
  };

  // --- Sticker VIDÉO : étape 2 — téléverser puis dériver l'URL rognée+découpée. ---
  const confirmVideoSticker = async () => {
    if (!videoStickerFile || !videoStickerCroppedPixels || !videoStickerDims) return;
    setProcessingVideoSticker(true);
    try {
      const secureUrl = await uploadVideoToCloudinary(videoStickerFile);
      const url = buildVideoStickerUrl(secureUrl, {
        x: videoStickerCroppedPixels.x,
        y: videoStickerCroppedPixels.y,
        w: videoStickerCroppedPixels.width,
        h: videoStickerCroppedPixels.height,
        start: videoTrimStart,
        end: videoTrimEnd,
      });
      addCustomSticker(url);
      setCustomStickers(getCustomStickers()); onSyncStickers?.(getCustomStickers());
      cancelVideoSticker();
    } catch (e: any) {
      alert(e?.message || t('sticker.videoCreateFailed'));
    } finally {
      setProcessingVideoSticker(false);
    }
  };

  // Aperçu de la découpe : boucle la vidéo entre début et fin choisis.
  useEffect(() => {
    const v = trimPreviewRef.current;
    if (!v || !videoStickerSrc) return;
    const onTime = () => {
      if (v.currentTime >= videoTrimEnd || v.currentTime < videoTrimStart) {
        v.currentTime = videoTrimStart;
        v.play().catch(() => {});
      }
    };
    v.addEventListener('timeupdate', onTime);
    try { v.currentTime = videoTrimStart; v.play().catch(() => {}); } catch { /* ignore */ }
    return () => v.removeEventListener('timeupdate', onTime);
  }, [videoStickerSrc, videoTrimStart, videoTrimEnd]);
  return { uploadingSticker, setUploadingSticker, stickerFileRef, stickerCropSrc, setStickerCropSrc, stickerCrop, setStickerCrop, stickerZoom, setStickerZoom, stickerCroppedPixels, setStickerCroppedPixels, videoStickerFileRef, videoStickerFile, setVideoStickerFile, videoStickerSrc, setVideoStickerSrc, videoStickerPoster, setVideoStickerPoster, videoStickerDims, setVideoStickerDims, videoStickerCrop, setVideoStickerCrop, videoStickerZoom, setVideoStickerZoom, videoStickerCroppedPixels, setVideoStickerCroppedPixels, videoStickerDuration, setVideoStickerDuration, videoTrimStart, setVideoTrimStart, videoTrimEnd, setVideoTrimEnd, processingVideoSticker, setProcessingVideoSticker, trimPreviewRef, handleCreateSticker, confirmStickerCrop, MAX_STICKER_CLIP, handleCreateVideoSticker, cancelVideoSticker, confirmVideoSticker };
}

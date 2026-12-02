import React from 'react';
import { Plus, Play, X } from 'lucide-react';
import { BASE_STICKERS, getCustomStickers, removeCustomSticker, isVideoSticker } from '../../utils/stickers';
import { useTranslation } from 'react-i18next';

export interface StickerPanelProps {
  showStickers: boolean;
  composerLocked: boolean;
  stickerFileRef: React.RefObject<HTMLInputElement>;
  handleCreateSticker: (file: File | null) => void;
  videoStickerFileRef: React.RefObject<HTMLInputElement>;
  handleCreateVideoSticker: (file: File | null) => void;
  uploadingSticker: boolean;
  processingVideoSticker: boolean;
  customStickers: string[];
  sendSticker: (value: string) => void;
  setCustomStickers: React.Dispatch<React.SetStateAction<string[]>>;
  onSyncStickers: (stickers: string[]) => void;
}

export default function StickerPanel({ showStickers, composerLocked, stickerFileRef, handleCreateSticker, videoStickerFileRef, handleCreateVideoSticker, uploadingSticker, processingVideoSticker, customStickers, sendSticker, setCustomStickers, onSyncStickers }: StickerPanelProps) {
  const { t } = useTranslation('messages');
  return (
    <>
              {/* Sélecteur de stickers (base + personnalisés) — masqué quand le
                  composer est verrouillé (blocage, droit de poster retiré). */}
              {showStickers && !composerLocked && (
                <div className="mb-2 p-2.5 bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-2xl shadow-[0_2px_10px_rgba(124,58,237,0.10)] max-h-56 overflow-y-auto animate-fade-in space-y-2">
                  <input
                    ref={stickerFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleCreateSticker(e.target.files?.[0] || null)}
                  />
                  <input
                    ref={videoStickerFileRef}
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => handleCreateVideoSticker(e.target.files?.[0] || null)}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-bold text-[#8A7A68]">{t('sticker.title')}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => stickerFileRef.current?.click()}
                        disabled={uploadingSticker}
                        className="flex items-center gap-1 text-[11px] font-bold text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#14100D] px-2 py-1 rounded-lg hover:bg-[#F5F2FD] disabled:opacity-50"
                      >
                        <Plus className="w-3 h-3" />{uploadingSticker ? t('sending') : t('sticker.image')}
                      </button>
                      <button
                        type="button"
                        onClick={() => videoStickerFileRef.current?.click()}
                        disabled={processingVideoSticker}
                        className="flex items-center gap-1 text-[11px] font-bold text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#14100D] px-2 py-1 rounded-lg hover:bg-[#F5F2FD] disabled:opacity-50"
                      >
                        <Play className="w-3 h-3" />{t('sticker.video')}
                      </button>
                    </div>
                  </div>
                  {customStickers.length > 0 && (
                    <div className="grid grid-cols-5 gap-2">
                      {customStickers.map((url) => (
                        <div key={url} className="relative group">
                          <button type="button" onClick={() => sendSticker(url)} className="block w-full aspect-square rounded-xl overflow-hidden bg-[#EBE4FB] dark:bg-[#3A2F27] active:scale-95 transition">
                            {isVideoSticker(url)
                              ? <video src={url} className="w-full h-full object-cover" muted loop autoPlay playsInline />
                              : <img src={url} alt={t('preview.sticker')} className="w-full h-full object-cover" referrerPolicy="no-referrer" />}
                          </button>
                          <button type="button" onClick={() => { removeCustomSticker(url); setCustomStickers(getCustomStickers()); onSyncStickers?.(getCustomStickers()); }} className="absolute -top-1 -end-1 bg-red-600 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition" title={t('common:delete')} aria-label={t('common:delete')}>
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-6 gap-1.5">
                    {BASE_STICKERS.map((s) => (
                      <button key={s} type="button" onClick={() => sendSticker(s)} className="text-3xl leading-none p-1 rounded-xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 active:scale-90 transition">
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
    </>
  );
}

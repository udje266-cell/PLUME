import React from 'react';
import { createPortal } from 'react-dom';
import { Image as ImageIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface ChatBackgroundModalProps {
  showBgPicker: boolean;
  setShowBgPicker: React.Dispatch<React.SetStateAction<boolean>>;
  bgFileRef: React.RefObject<HTMLInputElement>;
  handleBgUpload: (file: File | null) => Promise<void>;
  applyChatBg: (val: string) => void;
  chatBg: string;
  CHAT_BG_PRESETS: { id: string; label: string; css: string; }[];
  uploadingBg: boolean;
}

export default function ChatBackgroundModal({ showBgPicker, setShowBgPicker, bgFileRef, handleBgUpload, applyChatBg, chatBg, CHAT_BG_PRESETS, uploadingBg }: ChatBackgroundModalProps) {
  const { t } = useTranslation('messages');
  return (
    <>
      {/* MODALE : FOND DE LA DISCUSSION (5 fonds prédéfinis + image perso). */}
      {showBgPicker && createPortal(
        <div className="fixed inset-0 z-[2147483000] bg-black/60 flex items-end sm:items-center justify-center p-4" onClick={() => setShowBgPicker(false)}>
          <div className="w-full max-w-md bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[22px] border border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none p-4" onClick={(e) => e.stopPropagation()} style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
            <h3 className="font-serif font-bold text-sm mb-3">{t('bg.title')}</h3>
            <input ref={bgFileRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleBgUpload(e.target.files?.[0] || null)} />
            <div className="grid grid-cols-3 gap-2.5">
              <button onClick={() => applyChatBg('')} className={`aspect-square rounded-2xl border-2 flex items-center justify-center text-[10px] font-bold text-[#6B5A48] ${!chatBg ? 'border-[#7C3AED]' : 'border-transparent'} bg-[#EBE4FB] dark:bg-[#3A2F27]`}>{t('bg.none')}</button>
              {CHAT_BG_PRESETS.map((p) => (
                <button key={p.id} onClick={() => applyChatBg(p.id)} className={`aspect-square rounded-2xl border-2 ${chatBg === p.id ? 'border-[#7C3AED]' : 'border-transparent'} flex items-end p-1.5`} style={{ background: p.css }}>
                  <span className="text-[8px] font-bold text-[#241A14] bg-white/70 rounded px-1">{p.label}</span>
                </button>
              ))}
              <button onClick={() => bgFileRef.current?.click()} disabled={uploadingBg} className={`aspect-square rounded-2xl border-2 border-dashed border-[#9B78EA] flex flex-col items-center justify-center text-[9px] font-bold text-[#7C3AED] ${chatBg.startsWith('http') ? 'ring-2 ring-[#7C3AED]' : ''}`}>
                <ImageIcon className="w-4 h-4 mb-0.5" />{uploadingBg ? t('sending') : t('bg.myImage')}
              </button>
            </div>
            <button onClick={() => setShowBgPicker(false)} className="mt-4 w-full py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-bold">{t('common:close')}</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

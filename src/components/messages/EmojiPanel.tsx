import React from 'react';
import { EMOJIS } from './messageMeta';

export interface EmojiPanelProps {
  showEmojiPicker: boolean;
  composerLocked: boolean;
  messageInputRef: React.RefObject<HTMLTextAreaElement>;
  messageText: string;
  setMessageText: React.Dispatch<React.SetStateAction<string>>;
}

export default function EmojiPanel({ showEmojiPicker, composerLocked, messageInputRef, messageText, setMessageText }: EmojiPanelProps) {
  return (
    <>
              {/* Sélecteur d'émojis (rendus avec la police native du téléphone) */}
              {showEmojiPicker && !composerLocked && (
                <div className="mb-2 p-2 bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-2xl shadow-[0_2px_10px_rgba(124,58,237,0.10)] grid grid-cols-8 gap-1 max-h-40 overflow-y-auto animate-fade-in">
                  {EMOJIS.map((emo) => (
                    <button
                      key={emo}
                      type="button"
                      onClick={() => {
                        // Insertion a la position du curseur (repli : fin du texte).
                        const el = messageInputRef.current;
                        const start = el?.selectionStart ?? messageText.length;
                        const end = el?.selectionEnd ?? start;
                        setMessageText((prev) => prev.slice(0, start) + emo + prev.slice(end));
                        requestAnimationFrame(() => { try { el?.setSelectionRange(start + emo.length, start + emo.length); } catch { /* ignore */ } });
                      }}
                      className="text-xl leading-none p-1 rounded-lg hover:bg-[#F5F2FD] dark:hover:bg-white/5 active:scale-90 transition"
                    >
                      {emo}
                    </button>
                  ))}
                </div>
              )}
    </>
  );
}

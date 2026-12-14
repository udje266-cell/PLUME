import { type ChatShare } from '../../utils/chatContent';
import React from 'react';
import { Send, Plus, Loader2, Smile, Mic, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface ComposerFormProps {
  handleSend: (event: React.FormEvent) => Promise<void>;
  isRecording: boolean;
  uploadingVoice: boolean;
  handleDiscardVoiceNote: () => void;
  formatRecordTime: (secondsCount: number) => string;
  recordingSeconds: number;
  handleSendVoiceNote: () => void;
  showAttachments: boolean;
  attachmentProgress: number;
  sendingMessage: boolean;
  setShowAttachments: React.Dispatch<React.SetStateAction<boolean>>;
  setShowEmojiPicker: React.Dispatch<React.SetStateAction<boolean>>;
  setShowStickers: React.Dispatch<React.SetStateAction<boolean>>;
  messageInputRef: React.RefObject<HTMLTextAreaElement>;
  activeGroupId: string;
  messageText: string;
  handleTypingChange: (value: string) => void;
  pendingShare: ChatShare;
  startVoiceRecording: () => Promise<void>;
}

export default function ComposerForm({ handleSend, isRecording, uploadingVoice, handleDiscardVoiceNote, formatRecordTime, recordingSeconds, handleSendVoiceNote, showAttachments, attachmentProgress, sendingMessage, setShowAttachments, setShowEmojiPicker, setShowStickers, messageInputRef, activeGroupId, messageText, handleTypingChange, pendingShare, startVoiceRecording }: ComposerFormProps) {
  const { t } = useTranslation('messages');
  return (
    <>
              <form onSubmit={handleSend} className="flex items-end space-x-1.5">
                {isRecording || uploadingVoice ? (
                  /* Barre d'enregistrement vocal (privé ET groupe). */
                  <div className="flex-1 flex items-center gap-2 bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[16px] px-3 py-2 border-[1.5px] border-[#9B78EA]">
                    <button type="button" onClick={handleDiscardVoiceNote} disabled={uploadingVoice} title={t('common:cancel')} aria-label={t('common:cancel')} className="h-10 w-10 flex items-center justify-center rounded-full text-[#B3261E] dark:text-[#FF8A70] disabled:opacity-40 shrink-0">
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <span className="w-2.5 h-2.5 rounded-full bg-[#9B78EA] animate-pulse shrink-0" />
                    <span className="flex-1 text-xs font-semibold text-[#241A14] dark:text-[#F1E8DA]">
                      {uploadingVoice ? t('voice.sending') : t('voice.recording', { time: formatRecordTime(recordingSeconds) })}
                    </span>
                    <button
                      type="button"
                      onClick={handleSendVoiceNote}
                      disabled={uploadingVoice}
                      title={t('voice.send')} aria-label={t('voice.send')}
                      className="bg-[#9B78EA] border border-[#ECE7F3] disabled:opacity-50 text-[#241A14] h-10 w-10 flex items-center justify-center rounded-full shrink-0 active:scale-95 transition"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button type="button" aria-label={t('attach.add')} aria-expanded={showAttachments} disabled={attachmentProgress !== null || sendingMessage} onClick={() => { setShowAttachments(value => !value); setShowEmojiPicker(false); setShowStickers(false); }} className="h-11 w-11 shrink-0 rounded-full bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA] flex items-center justify-center disabled:opacity-50"><Plus className="w-6 h-6" /></button>
                    <textarea
                      id="message-input-chat-box"
                      ref={messageInputRef}
                      rows={1}
                      maxLength={2000}
                      enterKeyHint="enter"
                      placeholder={activeGroupId ? t('composer.placeholderClub') : t('composer.placeholder')}
                      className="flex-1 w-full min-w-0 min-h-[46px] resize-none bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] text-[15px] rounded-[22px] px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#7C3AED] text-[#241A14] dark:text-[#F1E8DA] placeholder-[#6B5A48] dark:placeholder-[#B8A992] leading-relaxed scrollbar-none"
                      value={messageText}
                      disabled={sendingMessage}
                      aria-label={t('composer.label')}
                      onChange={(e) => handleTypingChange(e.target.value)}
                      onFocus={() => { setShowEmojiPicker(false); setShowStickers(false); }}
                      onKeyDown={(e) => {
                        // Clavier physique : Entree = envoyer, Maj+Entree = nouvelle ligne.
                        // Sur telephone (ecran tactile), Entree revient a la ligne
                        // et on envoie avec le bouton.
                        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !isTouchDevice()) {
                          e.preventDefault();
                          handleSend(e as any);
                        }
                      }}
                    />

                    <button type="button" aria-label={t('composer.emojis')} onClick={() => { setShowEmojiPicker(value => !value); setShowStickers(false); setShowAttachments(false); }} className="self-center h-11 w-11 flex items-center justify-center rounded-full text-[#6B5A48] dark:text-[#B8A992] hover:bg-[#F5F2FD] dark:hover:bg-white/10 shrink-0"><Smile className="w-5 h-5" /></button>
                    {messageText.trim() || pendingShare || sendingMessage ? (
                      <button
                        id="send-message-chat-btn"
                        type="submit"
                        disabled={sendingMessage || attachmentProgress !== null}
                        aria-label={t('composer.send')}
                        className="disabled:opacity-50 bg-[#9B78EA] border border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] text-[#241A14] h-11 w-11 rounded-full transition shrink-0 flex items-center justify-center active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
                        title={t('common:send')}
                      >
                        {sendingMessage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 shrink-0" />}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={startVoiceRecording}
                        className="bg-[#7C3AED] border border-[#ECE7F3] text-[#FAF8FD] h-11 w-11 rounded-full transition shrink-0 flex items-center justify-center active:scale-95"
                        title={t('voice.record')} aria-label={t('voice.record')}
                      >
                        <Mic className="w-4 h-4 shrink-0" />
                      </button>
                    )}
                  </>
                )}
              </form>
    </>
  );
}

/** Vrai sur un telephone ou une tablette (pointeur principal = le doigt). */
function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

import React from 'react';
import { createPortal } from 'react-dom';
import { X, BarChart3 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface PollComposerModalProps {
  pollDraft: { q: string; options: string[]; };
  setPollDraft: React.Dispatch<React.SetStateAction<{ q: string; options: string[]; }>>;
  submitPoll: () => void;
}

export default function PollComposerModal({ pollDraft, setPollDraft, submitPoll }: PollComposerModalProps) {
  const { t } = useTranslation('messages');
  return (
    <>
          {/* MODALE DE CRÉATION DE SONDAGE (groupes). */}
          {pollDraft && createPortal(
            <div className="fixed inset-0 z-[2147483000] bg-[#241A14]/55 flex items-center justify-center p-4" onClick={() => setPollDraft(null)}>
              <div className="w-full max-w-sm bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[22px] border border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none p-5" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-2 mb-4">
                  <BarChart3 className="w-4 h-4 text-[#7C3AED]" />
                  <h3 className="font-bold text-sm text-[#241A14] dark:text-[#F1E8DA]">{t('poll.newTitle')}</h3>
                  <button onClick={() => setPollDraft(null)} className="ms-auto p-1 text-[#8A7A68] hover:text-[#241A14] dark:hover:text-white"><X className="w-4 h-4" /></button>
                </div>
                <input
                  value={pollDraft.q}
                  onChange={(e) => setPollDraft({ ...pollDraft, q: e.target.value })}
                  maxLength={200}
                  autoFocus
                  placeholder={t('poll.question')}
                  className="w-full bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2.5 text-sm outline-none focus:border-[#9B78EA] mb-3"
                />
                <div className="space-y-2">
                  {pollDraft.options.map((opt, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        value={opt}
                        onChange={(e) => { const o = [...pollDraft.options]; o[i] = e.target.value; setPollDraft({ ...pollDraft, options: o }); }}
                        maxLength={80}
                        placeholder={t('poll.option', { index: i + 1 })}
                        className="flex-1 bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-sm outline-none focus:border-[#9B78EA]"
                      />
                      {pollDraft.options.length > 2 && (
                        <button onClick={() => setPollDraft({ ...pollDraft, options: pollDraft.options.filter((_, j) => j !== i) })} className="text-[#8A7A68] hover:text-red-500 shrink-0"><X className="w-4 h-4" /></button>
                      )}
                    </div>
                  ))}
                </div>
                {pollDraft.options.length < 6 && (
                  <button onClick={() => setPollDraft({ ...pollDraft, options: [...pollDraft.options, ''] })} className="mt-2 text-[11px] font-bold text-[#7C3AED] hover:text-[#6A2FCF]">{t('poll.addOption')}</button>
                )}
                <button onClick={submitPoll} className="mt-4 w-full px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6A2FCF] text-white text-xs font-bold transition">{t('poll.create')}</button>
              </div>
            </div>,
            document.body,
          )}
    </>
  );
}

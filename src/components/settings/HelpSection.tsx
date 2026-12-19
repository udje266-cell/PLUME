/**
 * Paramètres > section « HelpSection ».
 * JSX repris tel quel de l'ancienne modale de ProfileView : l'état et les
 * handlers restent dans ProfileView et arrivent via `ctx` (aucune logique perdue).
 */

import { authHeaders } from '../../utils/auth';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LegacySettingsCtx } from './types';
import { BookOpenText } from 'lucide-react';
import { openUserGuide } from '../guide/UserGuide';

export default function HelpSection({ ctx }: { ctx: LegacySettingsCtx }) {
  const {
    expandedLegalSection,
    helpProblemText,
    setExpandedLegalSection,
    setHelpProblemText,
    setShowStatusToast,
  } = ctx;
  const { t } = useTranslation('settings');
  const [sending, setSending] = useState(false);
  return (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[11px] text-[#8A7A6A] font-serif leading-relaxed">
                      {t('help.intro')}
                    </p>

                    <button type="button" id="settings-open-guide" onClick={() => openUserGuide()} className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-[#7C3AED] dark:bg-[#B9A2F1] text-white dark:text-[#14100D] text-[14px] font-bold">
                      <BookOpenText className="w-5 h-5" aria-hidden />{t('help.openGuide')}
                    </button>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-4">
                      
                      {/* Signaler un problème */}
                      <div className="space-y-2 pb-1 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27] flex flex-col items-start gap-1">
                        <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block font-sans">{t('help.reportTitle')}</label>
                        <textarea 
                          placeholder={t('help.reportPlaceholder')}
                          value={helpProblemText}
                          onChange={(e) => setHelpProblemText(e.target.value)}
                          rows={2}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#D7C9F7] dark:border-[#3A2F27] text-xs px-2.5 py-2 rounded-xl text-[#1E1814] dark:text-[#ECE7F3] outline-none focus:border-[#7C3AED]"
                        />
                        <button
                          onClick={() => {
                            if (sending) return;
                            if (helpProblemText.trim()) {
                              const text = helpProblemText.trim();
                              setSending(true);
                              fetch('/api/support/report', {
                                method: 'POST',
                                headers: authHeaders({ 'Content-Type': 'application/json' }),
                                body: JSON.stringify({ text, device: navigator.userAgent }),
                              })
                                .then(async (r) => {
                                  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
                                  setHelpProblemText('');
                                  setShowStatusToast(t('help.reportSent'));
                                })
                                .catch((err) => setShowStatusToast(t('help.reportFailed', { reason: err.message || t('help.connection') })))
                                .finally(() => setSending(false));
                            } else {
                              setShowStatusToast(t('help.reportEmpty'));
                            }
                          }}
                          disabled={sending}
                          className="py-1 px-3 disabled:opacity-60 bg-[#7C3AED] hover:bg-[#5626A8] text-white rounded-lg text-[11px] font-black uppercase transition cursor-pointer"
                        >
                          {t('help.sendToSupport')}
                        </button>
                      </div>

                      {/* Rubrique d'Aide */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">{t('help.faqTitle')}</label>
                          <button
                            onClick={() => setExpandedLegalSection(expandedLegalSection === 'help' ? null : 'help')}
                            className="text-[#7C3AED] dark:text-[#9B78EA] text-[11px] font-black uppercase cursor-pointer"
                          >
                            {expandedLegalSection === 'help' ? t('help.hide') : t('help.show')}
                          </button>
                        </div>
                        {expandedLegalSection === 'help' && (
                          <div className="space-y-2 pt-1 font-serif text-[11px] text-[#4A3B2F] bg-white dark:bg-[#14100D] p-2.5 rounded-lg border border-[#7C3AED]/10">
                            <p><strong>{t('help.faq1q')}</strong><br/>{t('help.faq1a')}</p>
                            <p><strong>{t('help.faq2q')}</strong><br/>{t('help.faq2a')}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
  );
}

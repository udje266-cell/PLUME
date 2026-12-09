/**
 * Paramètres > section « ReadingSection ».
 * JSX repris tel quel de l'ancienne modale de ProfileView : l'état et les
 * handlers restent dans ProfileView et arrivent via `ctx` (aucune logique perdue).
 */

import { confirmDialog } from '../ui/ConfirmHost';
import { authHeaders } from '../../utils/auth';

import { useTranslation } from 'react-i18next';
import type { LegacySettingsCtx } from './types';
import PiperVoicesSettings from './PiperVoicesSettings';
import AudioDiagSetting from './AudioDiagSetting';

export default function ReadingSection({ ctx }: { ctx: LegacySettingsCtx }) {
  const {
    currentUser,
    onUpdateProfile,
    setShowStatusToast,
  } = ctx;
  const { t } = useTranslation('settings');
  // Valeurs stockees en base (francais) -> libelles traduits.
  const themeLabel = (v: string): string => t(`reading.themes.${v === 'Sépia' ? 'sepia' : v === 'Clair' ? 'light' : 'dark'}`);
  return (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[11px] text-[#8A7A6A] font-serif leading-relaxed">
                      {t('reading.intro')}
                    </p>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-4">
                      
                      {/* Thème de lecture du texte */}
                      <div className="space-y-1.5 flex-col flex">
                        <label className="text-[11px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">{t('reading.themeTitle')}</label>
                        <div className="grid grid-cols-3 gap-2">
                          {['Clair', 'Sombre', 'Sépia'].map((themeName) => {
                            const isSel = (currentUser.readingTheme ?? 'Sombre') === themeName;
                            return (
                              <button
                                key={themeName}
                                onClick={() => {
                                  onUpdateProfile({ readingTheme: themeName });
                                  setShowStatusToast(t('reading.themeSet', { theme: themeLabel(themeName) }));
                                }}
                                className={`py-1.5 px-3 rounded-xl text-[11px] uppercase tracking-wide font-black border transition cursor-pointer ${
                                  isSel 
                                    ? 'bg-[#7C3AED] text-white border-[#7C3AED]' 
                                    : 'bg-white dark:bg-[#14100D] text-[#3A2F27] dark:text-[#D7C9F7] border-[#ECE7F3] dark:border-[#3A2F27] hover:bg-[#F5F2FD]'
                                }`}
                              >
                                {themeLabel(themeName)}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Taille du texte */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">{t('reading.fontSize')}</label>
                        <select 
                          value={currentUser.readingFontSize ?? 'Standard'}
                          onChange={(e) => {
                            onUpdateProfile({ readingFontSize: e.target.value });
                          }}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs px-3 py-2 rounded-xl focus:outline-none"
                        >
                          <option value="Petit">{t('reading.sizes.small')}</option>
                          <option value="Standard">{t('reading.sizes.standard')}</option>
                          <option value="Grand">{t('reading.sizes.large')}</option>
                          <option value="Tres Grand">{t('reading.sizes.xlarge')}</option>
                        </select>
                      </div>

                      {/* Police de lecture */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">{t('reading.fontFamily')}</label>
                        <select 
                          value={currentUser.readingFontFamily ?? 'Sans-Serif'}
                          onChange={(e) => {
                            onUpdateProfile({ readingFontFamily: e.target.value });
                          }}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs px-3 py-2 rounded-xl focus:outline-none"
                        >
                          <option value="Sans-Serif">{t('reading.fonts.sans')}</option>
                          <option value="Serif">{t('reading.fonts.serif')}</option>
                          <option value="Monospace">{t('reading.fonts.mono')}</option>
                        </select>
                      </div>

                      {/* Mode Plein Écran */}
                      <div className="flex items-center justify-between pt-1.5 pb-2 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <label htmlFor="reading-switch-1" className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('reading.fullscreen')}</label>
                        <input id="reading-switch-1"  
                          type="checkbox" role="switch"
                          checked={currentUser.readingFullscreen ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ readingFullscreen: e.target.checked });
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Voix hors ligne (Piper, sur l'appareil) */}
                      <PiperVoicesSettings />
                      <AudioDiagSetting />

                      {/* Historique de lecture */}
                      <div className="space-y-2 pt-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-[#4A3B2F] uppercase tracking-wider block font-mono">{t('reading.history')}</label>
                          <button
                            onClick={async () => {
                              if (!(await confirmDialog(t('reading.clearConfirm'), { danger: true }))) return;
                              try {
                                const res = await fetch('/api/me/history', { method: 'DELETE', headers: authHeaders() });
                                if (!res.ok && res.status !== 204) throw new Error(`history ${res.status}`);
                                window.dispatchEvent(new CustomEvent('plume:history-cleared'));
                                setShowStatusToast(t('reading.cleared'));
                              } catch (e) {
                                console.error('[PLUME] Effacement historique :', e);
                                setShowStatusToast(t('reading.clearFailed'));
                              }
                            }}
                            className="text-[11px] uppercase font-black text-[#7C3AED] hover:text-[#5626A8] font-serif cursor-pointer"
                          >
                            {t('reading.clearAll')}
                          </button>
                        </div>
                        <p className="text-[11px] text-[#8A7A6A] italic">{t('reading.historyPrivate')}</p>
                      </div>
                    </div>
                  </div>
  );
}

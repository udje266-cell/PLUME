/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pied de page « site web » — visible uniquement sur grand ecran (>= lg).
 * Sur mobile, l'app garde son ergonomie plein ecran (pas de footer).
 */

import { Feather, LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ApkDownloadLink from './ApkDownloadLink';

type Tab = 'home' | 'explore' | 'library' | 'write' | 'messages' | 'profile' | 'admin' | 'achievements' | 'challenges';

interface SiteFooterProps {
  onChangeTab: (tab: Tab) => void;
  canWrite?: boolean;
  onLogout?: () => void;
}

export default function SiteFooter({ onChangeTab, canWrite, onLogout }: SiteFooterProps) {
  const { t } = useTranslation('misc');
  const year = new Date().getFullYear();
  return (
    <footer className="hidden lg:block border-t border-[#ECE7F3] dark:border-[#3A2F27]/15 bg-[#FAF8FD] dark:bg-[#14100D] mt-8">
      <div className="max-w-none mx-auto px-6 lg:px-10 xl:px-16 py-10 grid grid-cols-2 md:grid-cols-4 gap-8">
        {/* Marque */}
        <div className="col-span-2 md:col-span-1">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#9B78EA] text-white flex items-center justify-center">
              <Feather className="w-4 h-4" />
            </span>
            <span className="font-serif font-bold text-lg text-[#14100D] dark:text-white">PLUME</span>
          </div>
          <p className="text-xs text-[#6B5A48] dark:text-[#B8A992] leading-relaxed max-w-[220px]">
            {t('footer.tagline')}
          </p>
        </div>

        {/* Decouvrir */}
        <div>
          <h4 className="text-[11px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-3">{t('footer.discover')}</h4>
          <ul className="space-y-2 text-xs text-[#3A2F27] dark:text-[#EDE6DC]">
            <li><button onClick={() => onChangeTab('home')} className="hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] transition">{t('footer.home')}</button></li>
            <li><button onClick={() => onChangeTab('explore')} className="hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] transition">{t('footer.browse')}</button></li>
            <li><button onClick={() => onChangeTab('achievements')} className="hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] transition">{t('footer.achievements')}</button></li>
          </ul>
        </div>

        {/* Creer */}
        <div>
          <h4 className="text-[11px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-3">{t('footer.create')}</h4>
          <ul className="space-y-2 text-xs text-[#3A2F27] dark:text-[#EDE6DC]">
            <li><button onClick={() => onChangeTab(canWrite ? 'write' : 'profile')} className="hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] transition">{canWrite ? t('footer.writeWork') : t('footer.becomeAuthor')}</button></li>
            <li><button onClick={() => onChangeTab('messages')} className="hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] transition">{t('footer.messages')}</button></li>
            <li><button onClick={() => onChangeTab('profile')} className="hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] transition">{t('footer.myProfile')}</button></li>
          </ul>
        </div>

        {/* Communaute */}
        <div>
          <h4 className="text-[11px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-3">{t('footer.community')}</h4>
          <ul className="space-y-2 text-xs text-[#3A2F27] dark:text-[#EDE6DC]">
            <li><span className="text-[#8A7A6A]">{t('footer.rules')}</span></li>
            <li><a href="/privacy.html" target="_blank" rel="noopener noreferrer" className="hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] transition">{t('footer.privacy')}</a></li>
            <li><ApkDownloadLink variant="text" /></li>
            <li><a href="/terms.html" target="_blank" rel="noopener noreferrer" className="hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] transition">{t('footer.terms')}</a></li>
            {onLogout && (
              <li className="pt-1.5">
                <button
                  id="footer-logout"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 font-bold transition"
                >
                  <LogOut className="w-3.5 h-3.5" /> {t('footer.logout')}
                </button>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-[#ECE7F3] dark:border-zinc-900">
        <div className="max-w-none mx-auto px-6 lg:px-10 xl:px-16 py-4 flex items-center justify-between">
          <span className="text-[11px] text-[#8A7A6A]">{t('footer.copyright', { year })}</span>
          <span className="text-[11px] text-[#8A7A6A] flex items-center gap-1">{t('footer.madeWith')} <span className="text-[#7C3AED]">🪶</span></span>
        </div>
      </div>
    </footer>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Lien de telechargement de l'APK Android, affiche uniquement sur le site web
 * (inutile dans l'app native). Le serveur redirige /telecharger/android vers
 * le dernier APK publie par le workflow android-release.
 */

import { Capacitor } from '@capacitor/core';
import { Download, Share } from 'lucide-react';
import { isIos, isStandalone } from '../utils/pwa';
import { showToast } from '../utils/native';
import { useTranslation } from 'react-i18next';

export const APK_DOWNLOAD_PATH = '/telecharger/android';

interface ApkDownloadLinkProps {
  variant?: 'card' | 'row' | 'text';
  className?: string;
}

export default function ApkDownloadLink({ variant = 'card', className = '' }: ApkDownloadLinkProps) {
  const { t } = useTranslation('common');
  if (Capacitor.isNativePlatform() || isStandalone()) return null;

  // iPhone / iPad : pas d'APK possible -> mode d'emploi de la version web (PWA).
  if (isIos()) {
    if (variant === 'text') return null;
    if (variant === 'row') {
      return (
        <button type="button" onClick={() => showToast(t('apkDownload.iosHint'))} className={className}>
          <Share className="w-5 h-5 shrink-0" aria-hidden /><span>{t('apkDownload.iosLabel')}</span>
        </button>
      );
    }
    return (
      <div className={`flex items-center gap-3 rounded-2xl border border-[#D7C9F7] dark:border-[#3A2F27] bg-[#F5F2FD] dark:bg-[#1E1814] px-4 py-3 text-start ${className}`}>
        <span className="w-10 h-10 shrink-0 rounded-xl bg-[#7C3AED] text-white flex items-center justify-center">
          <Share className="w-5 h-5" aria-hidden />
        </span>
        <span className="flex flex-col">
          <span className="text-[14px] font-bold text-[#6A2FCF] dark:text-[#B9A2F1]">{t('apkDownload.iosLabel')}</span>
          <span className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{t('apkDownload.iosHint')}</span>
        </span>
      </div>
    );
  }

  if (variant === 'text') {
    return (
      <a href={APK_DOWNLOAD_PATH} download className={`inline-flex items-center gap-1.5 hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] transition ${className}`}>
        <Download className="w-3.5 h-3.5" aria-hidden /> {t('apkDownload.label')}
      </a>
    );
  }

  if (variant === 'row') {
    return (
      <a href={APK_DOWNLOAD_PATH} download className={className}>
        <Download className="w-5 h-5 shrink-0" aria-hidden /><span>{t('apkDownload.label')}</span>
      </a>
    );
  }

  return (
    <a
      href={APK_DOWNLOAD_PATH}
      download
      className={`flex items-center gap-3 rounded-2xl border border-[#D7C9F7] dark:border-[#3A2F27] bg-[#F5F2FD] dark:bg-[#1E1814] px-4 py-3 text-start hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C] transition ${className}`}
    >
      <span className="w-10 h-10 shrink-0 rounded-xl bg-[#7C3AED] text-white flex items-center justify-center">
        <Download className="w-5 h-5" aria-hidden />
      </span>
      <span className="flex flex-col">
        <span className="text-[14px] font-bold text-[#6A2FCF] dark:text-[#B9A2F1]">{t('apkDownload.label')}</span>
        <span className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{t('apkDownload.hint')}</span>
      </span>
    </a>
  );
}

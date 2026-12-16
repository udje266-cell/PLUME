/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Invitation a activer les notifications (site web et PWA). Montree une fois
 * a chaque personne connectee, nouvelle ou ancienne, apres quelques secondes.
 * Sur iPhone hors ecran d'accueil, explique d'abord comment ajouter PLUME a
 * l'ecran d'accueil (iOS n'envoie les notifications web qu'a l'app installee).
 * Jamais dans l'APK, jamais pendant la lecture, jamais deux fois de suite.
 */

import { useEffect, useState } from 'react';
import { Bell, Plus, Share, X } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { ensureWebPush, isIos, isNativeApp, isStandalone } from '../utils/pwa';
import { notificationPermission, requestNotificationPermission } from '../utils/notify';
import { NOTIF_PROMPT_KEY, notifPromptMode, parseNotifPromptRecord, type NotifPromptAnswer, type NotifPromptMode } from '../utils/notifPrompt';

const SHOW_DELAY_MS = 6000;

function readRecord() {
  try { return parseNotifPromptRecord(localStorage.getItem(NOTIF_PROMPT_KEY)); } catch { return null; }
}
function saveAnswer(answer: NotifPromptAnswer) {
  try { localStorage.setItem(NOTIF_PROMPT_KEY, JSON.stringify({ answer, at: Date.now() })); } catch { /* ignore */ }
}

function currentMode(): NotifPromptMode {
  const pushSupported = typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  return notifPromptMode({
    native: isNativeApp(),
    ios: isIos(),
    standalone: isStandalone(),
    pushSupported,
    permission: pushSupported ? notificationPermission() : 'unsupported',
    record: readRecord(),
    now: Date.now(),
  });
}

export default function NotificationPrompt({ active }: { active: boolean }) {
  const { t } = useTranslation('misc');
  const [mode, setMode] = useState<NotifPromptMode>('none');
  const [busy, setBusy] = useState(false);
  const [blockedHint, setBlockedHint] = useState(false);

  useEffect(() => {
    if (!active || mode !== 'none') return;
    const next = currentMode();
    if (next === 'none') return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      // Sans cle VAPID cote serveur, aucune notification ne partirait : on ne
      // propose rien plutot que de promettre ce qui ne marchera pas.
      try {
        const r = await fetch('/api/push/vapid');
        const d = await r.json().catch(() => ({}));
        if (!d?.key || cancelled) return;
      } catch { return; }
      if (!cancelled && currentMode() !== 'none') setMode(currentMode());
    }, SHOW_DELAY_MS);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [active, mode]);

  if (mode === 'none' || !active) return null;

  const later = () => { saveAnswer('later'); setMode('none'); };
  const enable = async () => {
    setBusy(true);
    const p = await requestNotificationPermission();
    setBusy(false);
    if (p === 'granted') {
      saveAnswer('enabled');
      ensureWebPush().catch(() => {});
      setMode('none');
    } else if (p === 'denied') {
      saveAnswer('blocked');
      setBlockedHint(true);
    } else {
      // Fenetre du navigateur fermee sans choix : on reproposera plus tard.
      later();
    }
  };

  return (
    <div className="fixed inset-0 z-[2147481500] flex items-end sm:items-center justify-center bg-black/40 px-3" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }} role="dialog" aria-modal="true" aria-labelledby="plume-notif-prompt-title">
      <div className="relative w-full max-w-sm bg-white dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27]/30 rounded-3xl shadow-[0_8px_32px_rgba(124,58,237,0.18)] p-5 animate-slide-up">
        <button onClick={blockedHint ? () => setMode('none') : later} className="absolute top-3 end-3 p-1 text-[#8A7A6A] hover:text-[#3A2F27] dark:hover:text-[#EDE6DC]" aria-label={t('common:close')}>
          <X className="w-4 h-4" />
        </button>
        <div className="w-12 h-12 rounded-2xl bg-[#7C3AED]/10 flex items-center justify-center mb-3">
          <Bell className="w-6 h-6 text-[#7C3AED]" />
        </div>
        <h2 id="plume-notif-prompt-title" className="text-[16px] font-bold text-[#14100D] dark:text-white leading-tight">
          {t('notifPrompt.title')}
        </h2>

        {blockedHint ? (
          <>
            <p className="text-[12.5px] text-[#6B5A48] dark:text-[#B8A992] leading-snug mt-2">{t('notifPrompt.blocked')}</p>
            <button onClick={() => setMode('none')} className="mt-4 w-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-[13px] font-bold py-2.5 rounded-xl">
              {t('notifPrompt.ok')}
            </button>
          </>
        ) : mode === 'ios-install' ? (
          <>
            <p className="text-[12.5px] text-[#6B5A48] dark:text-[#B8A992] leading-snug mt-2">{t('notifPrompt.iosIntro')}</p>
            <ol className="mt-3 space-y-2 text-[12.5px] text-[#3A2F27] dark:text-[#ECE7F3]">
              <li className="flex items-start gap-2">
                <span className="shrink-0 w-5 h-5 rounded-full bg-[#7C3AED] text-white text-[11px] font-bold flex items-center justify-center">1</span>
                <span><Trans t={t} i18nKey="notifPrompt.iosStep1" components={{ share: <Share className="inline w-3.5 h-3.5 -mt-0.5 text-[#7C3AED]" /> }} /></span>
              </li>
              <li className="flex items-start gap-2">
                <span className="shrink-0 w-5 h-5 rounded-full bg-[#7C3AED] text-white text-[11px] font-bold flex items-center justify-center">2</span>
                <span><Trans t={t} i18nKey="notifPrompt.iosStep2" components={{ b: <span className="font-bold" />, plus: <Plus className="inline w-3.5 h-3.5 -mt-0.5 text-[#7C3AED]" /> }} /></span>
              </li>
              <li className="flex items-start gap-2">
                <span className="shrink-0 w-5 h-5 rounded-full bg-[#7C3AED] text-white text-[11px] font-bold flex items-center justify-center">3</span>
                <span>{t('notifPrompt.iosStep3')}</span>
              </li>
            </ol>
            <button onClick={later} className="mt-4 w-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-[13px] font-bold py-2.5 rounded-xl">
              {t('notifPrompt.understood')}
            </button>
          </>
        ) : (
          <>
            <p className="text-[12.5px] text-[#6B5A48] dark:text-[#B8A992] leading-snug mt-2">{t('notifPrompt.body')}</p>
            <div className="mt-4 flex gap-2">
              <button onClick={later} className="flex-1 text-[13px] font-bold py-2.5 rounded-xl text-[#6B5A48] dark:text-[#B8A992] bg-[#F3EEFA] dark:bg-[#2A221C] hover:bg-[#ECE4F7]">
                {t('notifPrompt.later')}
              </button>
              <button onClick={enable} disabled={busy} className="flex-1 bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white text-[13px] font-bold py-2.5 rounded-xl">
                {t('notifPrompt.enable')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

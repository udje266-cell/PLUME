/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Programmer la publication d'un chapitre (date + heure locales). Le serveur
 * publie le chapitre a l'heure dite et previent les abonnes.
 */

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Clock } from 'lucide-react';

const pad = (n: number) => String(n).padStart(2, '0');
/** Valeur « AAAA-MM-JJTHH:MM » en heure LOCALE pour <input type="datetime-local">. */
function toLocalInput(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface Props {
  onClose: () => void;
  onConfirm: (iso: string) => void;
}

export default function ScheduleChapterModal({ onClose, onConfirm }: Props) {
  const { t } = useTranslation('write');
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  tomorrow.setMinutes(0, 0, 0);
  const [value, setValue] = useState(toLocalInput(tomorrow));
  const min = toLocalInput(new Date(Date.now() + 5 * 60 * 1000));
  const date = new Date(value);
  const valid = !Number.isNaN(date.getTime()) && date.getTime() > Date.now() + 60 * 1000;

  return createPortal(
    <div className="fixed inset-0 z-[2147483000] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={t('chapterStatus.scheduleTitle')} className="w-full max-w-sm rounded-3xl bg-[#FAF8FD] dark:bg-[#14100D] p-6 space-y-4" style={{ marginBottom: 'env(safe-area-inset-bottom)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <span className="w-9 h-9 rounded-full bg-[#7C3AED] text-white flex items-center justify-center"><Clock className="w-5 h-5" aria-hidden /></span>
          <h3 className="font-serif text-xl font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('chapterStatus.scheduleTitle')}</h3>
        </div>
        <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{t('chapterStatus.scheduleHint')}</p>
        <input
          id="schedule-chapter-at"
          type="datetime-local"
          value={value}
          min={min}
          onChange={(e) => setValue(e.target.value)}
          className="w-full min-h-[48px] rounded-2xl border border-[#D7C9F7] dark:border-[#3A2F27] bg-white dark:bg-[#1E1814] px-3 text-[16px] text-[#241A14] dark:text-[#F1E8DA]"
        />
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 min-h-[48px] rounded-full border border-[#D7C9F7] dark:border-[#3A2F27] font-bold text-[#5626A8] dark:text-[#D7C9F7]">{t('chapterStatus.scheduleCancel')}</button>
          <button type="button" disabled={!valid} onClick={() => onConfirm(date.toISOString())} className="flex-1 min-h-[48px] rounded-full bg-[#7C3AED] text-white font-bold disabled:opacity-50">{t('chapterStatus.scheduleConfirm')}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

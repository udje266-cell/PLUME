/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Programmer la publication d'un chapitre (date + heure locales). Le serveur
 * publie le chapitre a l'heure dite et previent les abonnes. L'auteur peut
 * aussi ANNONCER le chapitre : compte a rebours, accroche et titre mystere.
 */

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Clock, Megaphone } from 'lucide-react';

export const TEASER_MAX = 150;

export interface ScheduleAnnouncement {
  announced: boolean;
  teaser: string | null;
  hideTitle: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Valeur « AAAA-MM-JJTHH:MM » en heure LOCALE pour <input type="datetime-local">. */
function toLocalInput(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface Props {
  onClose: () => void;
  onConfirm: (iso: string, announcement: ScheduleAnnouncement) => void;
}

export default function ScheduleChapterModal({ onClose, onConfirm }: Props) {
  const { t } = useTranslation('write');
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  tomorrow.setMinutes(0, 0, 0);
  const [value, setValue] = useState(toLocalInput(tomorrow));
  const min = toLocalInput(new Date(Date.now() + 5 * 60 * 1000));
  const date = new Date(value);
  const valid = !Number.isNaN(date.getTime()) && date.getTime() > Date.now() + 60 * 1000;
  const [announced, setAnnounced] = useState(true);
  const [teaser, setTeaser] = useState('');
  const [hideTitle, setHideTitle] = useState(false);
  const teaserLength = Array.from(teaser).length;

  return createPortal(
    <div className="fixed inset-0 z-[2147483000] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={t('chapterStatus.scheduleTitle')} className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-3xl bg-[#FAF8FD] dark:bg-[#14100D] p-6 space-y-4" style={{ marginBottom: 'env(safe-area-inset-bottom)' }} onClick={(e) => e.stopPropagation()}>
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
        <div className="border-t border-[#E7DFF5] dark:border-[#3A2F27] pt-4 space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="flex items-start gap-2 min-w-0">
              <Megaphone className="w-4 h-4 mt-0.5 shrink-0 text-[#7C3AED] dark:text-[#B9A2F1]" aria-hidden />
              <span className="min-w-0">
                <span className="block text-[14px] font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('chapterStatus.announceLabel')}</span>
                <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{t('chapterStatus.announceHint')}</span>
              </span>
            </span>
            <input
              id="schedule-chapter-announce"
              type="checkbox"
              role="switch"
              checked={announced}
              onChange={(e) => setAnnounced(e.target.checked)}
              className="w-5 h-5 shrink-0 accent-[#7C3AED]"
            />
          </label>
          {announced && (
            <>
              <div>
                <label htmlFor="schedule-chapter-teaser" className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992] mb-1">{t('chapterStatus.teaserLabel')}</label>
                <textarea
                  id="schedule-chapter-teaser"
                  rows={2}
                  value={teaser}
                  maxLength={TEASER_MAX * 2}
                  onChange={(e) => setTeaser(Array.from(e.target.value.replace(/\n/g, ' ')).slice(0, TEASER_MAX).join(''))}
                  placeholder={t('chapterStatus.teaserPlaceholder')}
                  className="w-full rounded-2xl border border-[#D7C9F7] dark:border-[#3A2F27] bg-white dark:bg-[#1E1814] px-3 py-2 text-[15px] font-serif italic text-[#241A14] dark:text-[#F1E8DA] resize-none"
                />
                <p className="text-end text-[11px] text-[#9A8F86]">{teaserLength} / {TEASER_MAX}</p>
              </div>
              <label className="flex items-center gap-2 text-[13px] text-[#241A14] dark:text-[#F1E8DA] cursor-pointer">
                <input id="schedule-chapter-hide-title" type="checkbox" checked={hideTitle} onChange={(e) => setHideTitle(e.target.checked)} className="w-4 h-4 accent-[#7C3AED]" />
                {t('chapterStatus.hideTitle')}
              </label>
            </>
          )}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 min-h-[48px] rounded-full border border-[#D7C9F7] dark:border-[#3A2F27] font-bold text-[#5626A8] dark:text-[#D7C9F7]">{t('chapterStatus.scheduleCancel')}</button>
          <button type="button" disabled={!valid} onClick={() => onConfirm(date.toISOString(), { announced, teaser: announced && teaser.trim() ? teaser.trim() : null, hideTitle: announced && hideTitle })} className="flex-1 min-h-[48px] rounded-full bg-[#7C3AED] text-white font-bold disabled:opacity-50">{announced ? t('chapterStatus.scheduleAndAnnounce') : t('chapterStatus.scheduleConfirm')}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

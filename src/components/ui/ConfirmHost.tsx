/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Fenetres de confirmation et de saisie aux couleurs de PLUME (remplacent
 * window.confirm / window.prompt : non traduites, ni theme sombre ni RTL).
 * Usage : `if (await confirmDialog(t('...'))) action();`
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useAndroidBack } from '../../utils/backButton';

interface Request {
  kind: 'confirm' | 'prompt';
  message: string;
  danger?: boolean;
  /** Cle (namespace common) du bouton de validation ; « Confirmer » sinon. */
  okKey?: string;
  defaultValue?: string;
  resolve: (v: boolean | string | null) => void;
}

const EVENT = 'plume:dialog';

export function confirmDialog(message: string, options: { danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent<Request>(EVENT, { detail: { kind: 'confirm', message, danger: options.danger, resolve: (v) => resolve(v === true) } }));
  });
}

/** Confirmation avant une suppression : bouton rouge « Supprimer ». */
export function confirmDelete(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent<Request>(EVENT, { detail: { kind: 'confirm', message, danger: true, okKey: 'delete', resolve: (v) => resolve(v === true) } }));
  });
}

export function promptDialog(message: string, defaultValue = ''): Promise<string | null> {
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent<Request>(EVENT, { detail: { kind: 'prompt', message, defaultValue, resolve: (v) => resolve(typeof v === 'string' ? v : null) } }));
  });
}

export default function ConfirmHost() {
  const { t } = useTranslation('common');
  const [req, setReq] = useState<Request | null>(null);
  const [value, setValue] = useState('');
  const okRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onReq = (e: Event) => {
      const d = (e as CustomEvent<Request>).detail;
      previousFocus.current = document.activeElement as HTMLElement | null;
      setValue(d.defaultValue || '');
      setReq(d);
    };
    window.addEventListener(EVENT, onReq);
    return () => window.removeEventListener(EVENT, onReq);
  }, []);

  useEffect(() => {
    if (!req) return;
    (req.kind === 'prompt' ? inputRef.current : okRef.current)?.focus();
  }, [req]);

  const close = (v: boolean | string | null) => {
    req?.resolve(v);
    setReq(null);
    previousFocus.current?.focus?.();
  };
  useAndroidBack(() => { if (!req) return false; close(req.kind === 'prompt' ? null : false); return true; });

  if (!req) return null;
  const cancel = () => close(req.kind === 'prompt' ? null : false);
  const ok = () => close(req.kind === 'prompt' ? value : true);

  return createPortal(
    <div className="fixed inset-0 z-[2147483600] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3" onClick={cancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={req.message}
        className="w-full max-w-sm rounded-3xl bg-[#FAF8FD] dark:bg-[#14100D] p-6 space-y-4 text-start"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') cancel(); if (e.key === 'Enter' && req.kind === 'prompt') ok(); }}
      >
        <p className="text-[16px] leading-relaxed text-[#241A14] dark:text-[#F1E8DA] whitespace-pre-line">{req.message}</p>
        {req.kind === 'prompt' && (
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full min-h-[48px] rounded-2xl border border-[#D7C9F7] dark:border-[#3A2F27] bg-white dark:bg-[#1E1814] px-3 text-[16px] text-[#241A14] dark:text-[#F1E8DA]"
          />
        )}
        <div className="flex gap-2">
          <button type="button" onClick={cancel} className="flex-1 min-h-[48px] rounded-full border border-[#D7C9F7] dark:border-[#3A2F27] font-bold text-[#5626A8] dark:text-[#D7C9F7]">{t('cancel')}</button>
          <button
            ref={okRef}
            type="button"
            onClick={ok}
            className={`flex-1 min-h-[48px] rounded-full font-bold text-white ${req.danger ? 'bg-[#B3261E]' : 'bg-[#7C3AED]'}`}
          >
            {t(req.okKey || 'confirm')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

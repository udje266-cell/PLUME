import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export type ReaderToastTone = 'info' | 'error';
type ToastState = { id: number; message: string; tone: ReaderToastTone } | null;

const TOAST_DURATION_MS = 3200;
const ERROR_TOAST_DURATION_MS = 5000;

/** Petit toast non bloquant pour remplacer les alert() natifs du lecteur. */
export function useReaderToast() {
  const [toast, setToast] = useState<ToastState>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((message: string, tone: ReaderToastTone = 'info') => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ id: Date.now(), message, tone });
    timerRef.current = setTimeout(() => setToast(null), tone === 'error' ? ERROR_TOAST_DURATION_MS : TOAST_DURATION_MS);
  }, []);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  const dismiss = useCallback(() => setToast(null), []);
  return { toast, showToast, dismiss };
}

export default function ReaderToast({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  if (!toast) return null;
  const isError = toast.tone === 'error';
  // Region live stable (pas de key par toast) : seul le texte change.
  return createPortal(
    <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+24px)] z-[2147483200] flex justify-center px-4 pointer-events-none">
      <div
        role={isError ? 'alert' : 'status'}
        aria-live={isError ? 'assertive' : 'polite'}
        onClick={onDismiss}
        className={`pointer-events-auto max-w-md w-full rounded-2xl px-4 py-3 text-[13px] font-bold leading-snug border-[1.5px] shadow-[0_4px_16px_rgba(124,58,237,0.12)] animate-fade-in ${
          isError
            ? 'bg-[#FAF8FD] dark:bg-[#1E1814] text-[#5626A8] dark:text-[#D7C9F7] border-[#9B78EA]'
            : 'bg-[#F5F2FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border-[#ECE7F3] dark:border-[#3A2F27]'
        }`}
      >
        {toast.message}
      </div>
    </div>,
    document.body,
  );
}

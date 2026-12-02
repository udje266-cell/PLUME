import { useState, useEffect } from 'react';
import { TOAST_DURATION_MS, TOAST_EVENT } from '../utils/native';

export function useAppToasts() {
  // Custom State for Floating Premium Achievements Toasts
  const [unlockedToasts, setUnlockedToasts] = useState<any[]>([]);
  // Toasts simples (remplacent alert() natif) : voir showToast() dans utils/native.
  const [appToasts, setAppToasts] = useState<{ id: string; message: string }[]>([]);
  useEffect(() => {
    const push = (message: string) => {
      const id = `${Date.now()}_${Math.random()}`;
      setAppToasts((prev) => [...prev, { id, message }].slice(-3));
      window.setTimeout(() => setAppToasts((prev) => prev.filter((t) => t.id !== id)), TOAST_DURATION_MS);
    };
    const onToast = (e: Event) => push(String((e as CustomEvent<string>).detail ?? ''));
    window.addEventListener(TOAST_EVENT, onToast);
    // Tout alert() restant dans l'app s'affiche en toast, jamais en boite native.
    const nativeAlert = window.alert;
    window.alert = (msg?: unknown) => push(String(msg ?? ''));
    return () => { window.removeEventListener(TOAST_EVENT, onToast); window.alert = nativeAlert; };
  }, []);

  return { unlockedToasts, setUnlockedToasts, appToasts, setAppToasts };
}

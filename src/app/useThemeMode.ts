import { useState, useEffect } from 'react';
import { type ThemeMode } from '../components/settings/types';

export function useThemeMode() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('plume_dark_mode');
    return saved ? JSON.parse(saved) : false; // Thème CLAIR par défaut (choix produit).
  });

  // Mode d'apparence (Paramètres › Apparence) : clair, sombre ou « système »
  // (suit prefers-color-scheme). darkMode reste l'état effectif appliqué.
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const m = localStorage.getItem('plume_theme_mode');
      if (m === 'light' || m === 'dark' || m === 'system') return m;
      return localStorage.getItem('plume_dark_mode') === 'true' ? 'dark' : 'light';
    } catch { return 'light'; }
  });
  useEffect(() => {
    try { localStorage.setItem('plume_theme_mode', themeMode); } catch { /* stockage indisponible */ }
    if (themeMode !== 'system') { setDarkMode(themeMode === 'dark'); return; }
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    setDarkMode(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setDarkMode(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [themeMode]);

  return { darkMode, themeMode, setThemeMode };
}

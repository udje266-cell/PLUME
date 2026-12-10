// Polices des styles de nom (boutique) : seuls les caracteres latins ; un
// fichier n'est telecharge que si un pseudo l'utilise.
import '@fontsource/caveat/latin-700.css';
import '@fontsource/great-vibes/latin-400.css';
import '@fontsource/special-elite/latin-400.css';
import '@fontsource/unifrakturmaguntia/latin-400.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/cinzel-decorative/latin-700.css';
import '@fontsource/press-start-2p/latin-400.css';
import '@fontsource/pacifico/latin-400.css';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
// Patche window.fetch (base URL du backend + token d'auth) AVANT tout appel API.
import './utils/api';
// i18n (langue, <html lang/dir>) initialisé avant le premier rendu.
import i18n, { i18nReady } from './i18n';
import { initNative } from './utils/native';
import { initPWA } from './utils/pwa';
import { primeAudio } from './utils/notify';
import { PIPER_PRELOAD_DELAY_MS, readPiperLastUsed, shouldPreloadPiper } from './utils/piper/preloadPolicy';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { reportClientError } from './utils/reportError';
import './index.css';

// Initialisation native (splash, barre d'état, safe-areas) — no-op en web.
initNative();
// Initialisation PWA (Service Worker, install, Web Push) — no-op en natif.
initPWA();
// Débloque l'audio des notifications au 1er geste utilisateur.
primeAudio();
// Voix Piper : moteur (ONNX Runtime) et modèle chargés SEULEMENT en tâche de
// fond, plusieurs secondes après le démarrage, si l'audio a servi récemment
// (24 h sur un appareil lent, 7 jours sinon). Jamais pendant le démarrage.
const audioEnabled = () => { try { return localStorage.getItem('plume.audio.enabled') !== '0'; } catch { return true; } };
setTimeout(() => {
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (!shouldPreloadPiper({ lastUsedAt: readPiperLastUsed(), now: Date.now(), cores: nav.hardwareConcurrency, memoryGb: nav.deviceMemory, audioEnabled: audioEnabled() })) return;
  import('./utils/piper/engine').then((m) => m.preloadLastPiperVoice(audioEnabled)).catch(() => { /* préchargement facultatif */ });
}, PIPER_PRELOAD_DELAY_MS);

// Filet de sécurité GLOBAL : une erreur d'init de module ou une promesse rejetée
// (hors rendu React) laisserait sinon le WebView sur l'écran noir du splash. Si
// la racine reste vide après une erreur, on affiche un message lisible.
function showFatal(message: string) {
  const root = document.getElementById('root');
  if (!root || root.childElementCount > 0) return; // l'app a déjà rendu : on n'écrase rien
  root.innerHTML =
    '<div style="position:fixed;inset:0;background:#0E0E14;color:#fff;display:flex;' +
    'flex-direction:column;align-items:center;justify-content:center;padding:24px;' +
    'text-align:center;font-family:system-ui,sans-serif">' +
    '<div style="font-size:40px;margin-bottom:12px">🪶</div>' +
    '<h1 style="font-size:18px;font-weight:800;margin:0 0 8px"></h1>' +
    '<p style="font-size:13px;opacity:.7;max-width:420px;margin:0 0 16px">' +
    '</p>' +
    '<button onclick="window.location.reload()" style="background:#7C3AED;color:#fff;' +
    'border:none;border-radius:12px;padding:12px 28px;font-size:14px;font-weight:800"></button>' +
    '<pre style="font-size:11px;text-align:left;background:rgba(255,255,255,.06);' +
    'border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:12px;max-width:520px;' +
    'margin-top:18px;max-height:200px;overflow:auto;white-space:pre-wrap;color:#ffb4b4"></pre></div>';
  // Textes injectes via textContent (traduits, jamais interpretes comme HTML).
  const h1 = root.querySelector('h1');
  if (h1) h1.textContent = i18n.t('app:fatal.title');
  const p = root.querySelector('p');
  if (p) p.textContent = i18n.t('app:fatal.body');
  const btn = root.querySelector('button');
  if (btn) btn.textContent = i18n.t('common:reload');
  const pre = root.querySelector('pre');
  if (pre) pre.textContent = message;
}
window.addEventListener('error', (e) => {
  reportClientError(e?.error || e?.message, 'window.error');
  showFatal(String(e?.error?.stack || e?.message || e));
});
window.addEventListener('unhandledrejection', (e) => {
  reportClientError((e as any)?.reason, 'unhandledrejection');
  showFatal(String((e as any)?.reason?.stack || (e as any)?.reason || i18n.t('app:fatal.rejected')));
});

// Langue active prête avant le 1er rendu (fr : immédiat ; autre langue : morceau
// local, quelques ms). Plafonné pour ne jamais bloquer l'ouverture.
const I18N_WAIT_MAX_MS = 1500;
Promise.race([i18nReady.catch(() => undefined), new Promise((r) => setTimeout(r, I18N_WAIT_MAX_MS))]).then(renderApp);

function renderApp() {
  try {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    );
  } catch (e: any) {
    showFatal(String(e?.stack || e?.message || e));
  }
}

// iOS (PWA) ignore user-scalable=no : on bloque le pincement a la main.
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

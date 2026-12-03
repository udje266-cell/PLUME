import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function dropOrtWasm(): Plugin {
  return {
    name: 'plume-drop-ort-wasm',
    generateBundle(_opts, bundle) {
      for (const name of Object.keys(bundle)) {
        if (/ort-wasm.*\.wasm$/.test(name)) delete bundle[name];
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    // Worker Piper (synthese vocale sur l'appareil) : modules ES (import dynamique d'ONNX Runtime).
    // Le binaire ONNX Runtime (12 Mo) n'est PAS embarque (ni dans l'APK) : il est
    // telecharge a la demande avec la voix et fourni via env.wasm.wasmBinary.
    worker: { format: 'es' as const, plugins: () => [dropOrtWasm()] },
    build: {
      // L'app est une SPA chargée d'un bloc (pas de routing par pages) : un
      // bundle un peu volumineux est attendu. On relève le seuil d'alerte.
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        output: {
          // Une langue = un morceau (« locale-en »…), chargé à la demande mais
          // embarqué dans l'APK (hors ligne). Le français reste dans le bundle.
          manualChunks(id: string) {
            const m = id.match(/[\\/]src[\\/]locales[\\/]([a-z]{2})[\\/][^\\/]+\.json$/);
            if (m && m[1] !== 'fr') return `locale-${m[1]}`;
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    test: {
      // Les skills d'agent (.agents/, .claude/) embarquent leurs propres tests :
      // ils ne font pas partie de l'appli.
      exclude: ['**/node_modules/**', '**/dist/**', '.agents/**', '.claude/**', 'e2e/**'],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

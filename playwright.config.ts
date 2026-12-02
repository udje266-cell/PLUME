/**
 * Parcours E2E (Playwright Test). Base dédiée : E2E_DATABASE_URL
 * (par défaut plume_e2e locale, utilisateur plume/plume — base jetable, aucun
 * secret réel). Le serveur Express (mode dev + Vite) est démarré par webServer.
 */
import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';

const PORT = Number(process.env.E2E_PORT || 3100);
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL || 'postgresql://plume:plume@localhost:5432/plume_e2e';
// Chromium préinstallé dans certains environnements (pas de `playwright install`).
const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium';
const executablePath = process.env.PW_CHROMIUM_PATH || (fs.existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);

process.env.DATABASE_URL = E2E_DATABASE_URL;

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    locale: 'fr-FR',
    serviceWorkers: 'block',
    ...devices['Pixel 7'],
    browserName: 'chromium',
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: {
    command: 'npx tsx server.ts',
    url: `http://localhost:${PORT}/api/health`,
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    stdout: process.env.E2E_DEBUG ? 'pipe' : 'ignore',
    env: {
      PORT: String(PORT),
      NODE_ENV: 'development',
      DATABASE_URL: E2E_DATABASE_URL,
      DIRECT_URL: E2E_DATABASE_URL,
      JWT_SECRET: 'e2e-only-not-a-secret-0123456789',
      E2E_DISABLE_RATE_LIMIT: '1',
      OTP_DEV_LOG: '1',
      BREVO_API_KEY: '',
      REDIS_URL: '',
    },
  },
});

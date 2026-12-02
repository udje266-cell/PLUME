import { expect, type Page } from '@playwright/test';
import { readOtp } from './db';

export const SHOTS = process.env.E2E_SHOTS_DIR;

export function uniqueUser(prefix: string) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return { username: `${prefix}_${id}`.slice(0, 24), email: `${prefix}.${id}@e2e.test`, password: 'Plume2026ok' };
}

/** Démarre sur l'écran de connexion, en français, thème clair. */
export async function openApp(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      if (!sessionStorage.getItem('e2e_init')) {
        localStorage.setItem('plume_lang', 'fr');
        sessionStorage.setItem('e2e_init', '1');
      }
    } catch { /* stockage indisponible */ }
  });
  await page.goto('/');
}

export async function register(page: Page, user: { username: string; email: string; password: string }, role: 'Lecteur' | 'Auteur' = 'Auteur'): Promise<void> {
  await openApp(page);
  await page.getByRole('button', { name: /S'inscrire gratuitement/ }).click();
  await page.getByPlaceholder('Alex_Plume_21').fill(user.username);
  await page.getByPlaceholder('contact@plume.ovh').fill(user.email);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByLabel('Date de naissance').fill('1995-04-12');
  await page.getByRole('radiogroup', { name: 'Genre' }).getByRole('radio').first().click();
  await page.getByRole('button', { name: role, exact: true }).click();
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByText('Code de validation').first()).toBeVisible();
  const code = await readOtp(user.email);
  const boxes = page.locator('input[inputmode="numeric"]');
  for (let i = 0; i < 6; i += 1) await boxes.nth(i).fill(code[i]);
  await page.getByRole('button', { name: 'Vérifier le code' }).click();
}

export async function login(page: Page, email: string, password: string): Promise<void> {
  await openApp(page);
  await page.getByPlaceholder('nom@exemple.com').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
}

/** Ouvre Profil → Paramètres → une section. */
export async function openSettings(page: Page, sectionId: string): Promise<void> {
  await page.locator('#nav-tab-profile').click();
  await page.locator('#profile-settings-btn').click();
  await page.locator(`#settings-item-${sectionId}`).click();
}

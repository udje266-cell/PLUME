import { expect, test } from '@playwright/test';
import { login, openSettings, register, uniqueUser } from './helpers';
import { DEMO_PASSWORD, db } from './db';

test('changement de langue : anglais puis arabe (RTL)', async ({ page }) => {
  await login(page, 'aria.demo@plume.app', DEMO_PASSWORD);
  await openSettings(page, 'language');
  await page.getByRole('radio', { name: 'English', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await page.getByRole('radio', { name: 'العربية', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  // Langue mémorisée côté serveur (pushs traduits) dès la requête suivante.
  await page.reload();
  await expect(page.locator('#nav-tab-home')).toContainText('الرئيسية');
  await expect.poll(async () => (await db().user.findUnique({ where: { email: 'aria.demo@plume.app' } }))?.locale).toBe('ar');
});

test('mode sombre', async ({ page }) => {
  await login(page, 'marcus.demo@plume.app', DEMO_PASSWORD);
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await page.locator('#theme-toggle-btn').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
});

test('suppression de compte', async ({ page }) => {
  page.on('dialog', (dialog) => { void dialog.accept(); });
  const user = uniqueUser('depart');
  await register(page, user, 'Lecteur');
  await expect(page.locator('#nav-tab-home')).toBeVisible();
  await openSettings(page, 'data');
  await page.getByRole('button', { name: 'Supprimer définitivement' }).click();
  // Confirmation PLUME (fenetre de l'appli, plus la boite systeme).
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmer' }).click();
  const credential = page.locator('#delete-account-credential');
  await credential.fill(user.password);
  await credential.locator('xpath=..').getByRole('button').last().click();
  await expect(page.getByRole('button', { name: 'Se connecter', exact: true })).toBeVisible();
  await expect.poll(async () => db().user.count({ where: { email: user.email } })).toBe(0);
});

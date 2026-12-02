import { expect, test } from '@playwright/test';
import { login, register, uniqueUser } from './helpers';
import { DEMO_PASSWORD, db } from './db';

test('inscription par e-mail avec code OTP', async ({ page }) => {
  const user = uniqueUser('lea');
  await register(page, user, 'Lecteur');
  await expect(page.locator('#nav-tab-home')).toBeVisible();
  const created = await db().user.findUnique({ where: { email: user.email } });
  expect(created?.username).toBe(user.username);
  expect(created?.role).toBe('Lecteur');
});

test('connexion avec un compte existant', async ({ page }) => {
  await login(page, 'theo.demo@plume.app', DEMO_PASSWORD);
  await expect(page.locator('#nav-tab-home')).toBeVisible();
  await expect(page.getByRole('button', { name: /Découvrir Dossier 17/ }).first()).toBeVisible();
});

test('connexion refusée avec un mauvais mot de passe', async ({ page }) => {
  await login(page, 'theo.demo@plume.app', 'mauvais-mot-de-passe-1');
  await expect(page.locator('#nav-tab-home')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Se connecter', exact: true })).toBeVisible();
});

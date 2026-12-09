import { expect, test } from '@playwright/test';
import { login } from './helpers';
import { DEMO_PASSWORD, db } from './db';

const FOLLOWER_EMAILS = ['theo.demo@plume.app', 'sara.demo@plume.app', 'lina.demo@plume.app', 'aria.demo@plume.app'];

test("profil d'un autre utilisateur depuis la fiche d'une oeuvre", async ({ page }) => {
  const story = await db().story.findFirstOrThrow({ where: { title: 'Dossier 17' } });
  const author = await db().user.findUniqueOrThrow({ where: { id: story.authorId } });
  // L'auteur a des abonnés et masque ses listes : comme TikTok, le NOMBRE reste
  // visible, seule la liste est privée.
  const followers = await db().user.findMany({ where: { email: { in: FOLLOWER_EMAILS } } });
  for (const f of followers) {
    if (f.id === author.id) continue;
    await db().follow.upsert({ where: { followerId_followingId: { followerId: f.id, followingId: author.id } }, create: { followerId: f.id, followingId: author.id }, update: {} });
  }
  await db().user.update({ where: { id: author.id }, data: { showFriends: false, showFollowers: false } });
  const expected = await db().follow.count({ where: { followingId: author.id } });
  expect(expected).toBeGreaterThan(1);

  try {
    await login(page, 'elena.demo@plume.app', DEMO_PASSWORD);
    await page.getByRole('button', { name: /Découvrir Dossier 17/ }).first().click();
    await page.getByRole('button', { name: 'Auteur', exact: true }).click();
    await page.getByRole('button', { name: /Voir le profil/ }).click();

    // C'est bien le profil de l'auteur (pas le mien), sans la fiche par-dessus.
    await expect(page.locator(`#profile-follow-action-${author.id}`)).toBeVisible();
    await expect(page.locator('#profile-edit-button')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Commencer la lecture' })).toHaveCount(0);
    await expect(page.locator(`#profile-stat-followers-${author.id}`)).toContainText(String(expected));
    await page.locator(`#profile-stat-followers-${author.id}`).click();
    await expect(page.getByText('Ce membre a choisi de garder cette liste privée.')).toBeVisible();
    await page.keyboard.press('Escape');

    // Retour (bouton Android) : on revient sur la fiche de l'oeuvre.
    await page.evaluate(() => (window as unknown as { __plumeHandleBack: () => boolean }).__plumeHandleBack());
    await expect(page.getByRole('button', { name: 'Commencer la lecture' })).toBeVisible();
  } finally {
    await db().user.update({ where: { id: author.id }, data: { showFriends: true, showFollowers: true } });
  }
});

test("changement de compte ne montre pas l'ancien profil", async ({ page }) => {
  const theo = await db().user.findUniqueOrThrow({ where: { email: 'theo.demo@plume.app' } });
  const sara = await db().user.findUniqueOrThrow({ where: { email: 'sara.demo@plume.app' } });

  const story = await db().story.findFirstOrThrow({ where: { title: 'Dossier 17' } });

  await login(page, 'theo.demo@plume.app', DEMO_PASSWORD);
  await page.locator('#nav-tab-profile').click();
  await expect(page.locator('#profile-edit-button')).toBeVisible();
  await expect(page.locator(`#profile-stat-followers-${theo.id}`)).toBeVisible();
  // Théo consulte le profil d'un auteur puis se déconnecte depuis le menu latéral.
  await page.locator('#nav-tab-home').click();
  await page.getByRole('button', { name: /Découvrir Dossier 17/ }).first().click();
  await page.getByRole('button', { name: 'Auteur', exact: true }).click();
  await page.getByRole('button', { name: /Voir le profil/ }).click();
  await expect(page.locator(`#profile-follow-action-${story.authorId}`)).toBeVisible();
  // Profil immersif : plus d'en-tete, on ouvre le menu lateral par son evenement.
  await page.evaluate(() => window.dispatchEvent(new Event('plume:open-sidebar')));
  await page.getByRole('button', { name: 'Déconnexion' }).click();
  await page.locator('#sidebar-logout-btn').click();
  await expect(page.getByRole('button', { name: 'Se connecter', exact: true })).toBeVisible();

  // Même contexte navigateur : localStorage conservé.
  await page.getByPlaceholder('nom@exemple.com').fill('sara.demo@plume.app');
  await page.locator('input[type="password"]').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page.locator('#nav-tab-home')).toBeVisible();
  // Sans cliquer sur l'onglet (qui réinitialise) : l'écran restauré n'est pas l'ancien profil consulté.
  await expect(page.locator(`#profile-follow-action-${story.authorId}`)).toHaveCount(0);
  await page.locator('#nav-tab-profile').click();
  await expect(page.locator('#profile-edit-button')).toBeVisible();
  await expect(page.locator(`#profile-stat-followers-${sara.id}`)).toBeVisible();
  await expect(page.locator(`#profile-stat-followers-${theo.id}`)).toHaveCount(0);
});

import { expect, test } from '@playwright/test';
import { login } from './helpers';
import { DEMO_PASSWORD, db } from './db';

test('accueil → fiche → lecture → chapitre suivant → bibliothèque', async ({ page }) => {
  const sara = await db().user.findUniqueOrThrow({ where: { email: 'sara.demo@plume.app' } });
  const story = await db().story.findFirstOrThrow({ where: { title: 'Dossier 17' } });
  // État initial maîtrisé : pas encore en favori ni en bibliothèque.
  await db().favorite.deleteMany({ where: { userId: sara.id, storyId: story.id } });
  await db().readingProgress.deleteMany({ where: { userId: sara.id } });
  await db().readingListEntry.deleteMany({ where: { userId: sara.id } });
  await db().chapterRead.deleteMany({ where: { userId: sara.id } });
  await db().readingHistory.deleteMany({ where: { userId: sara.id } });
  await login(page, 'sara.demo@plume.app', DEMO_PASSWORD);
  await page.getByRole('button', { name: /Découvrir Dossier 17/ }).first().click();

  // Fiche de l'œuvre
  await expect(page.getByRole('button', { name: 'Commencer la lecture' })).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter aux favoris' }).first().click();

  // Lecture du chapitre 1 puis passage au suivant
  await page.getByRole('button', { name: 'Commencer la lecture' }).click();
  await expect(page.locator('#reader-back-btn')).toBeVisible();
  await page.locator('#end-of-chapter-next').click();
  await expect(page.getByText(/Chapitre II/).first()).toBeVisible();
  await expect(page.locator('#end-of-chapter-next')).toHaveCount(0);

  await expect.poll(async () => db().favorite.count({ where: { userId: sara.id, storyId: story.id } })).toBe(1);

  await page.locator('#reader-back-btn').click();
  await page.goto('/');
  await page.locator('#nav-tab-library').click();
  // La fiche ajoutée en favori apparaît dans la collection « Favoris ».
  await page.getByRole('button', { name: /Favoris/ }).first().click();
  await expect(page.getByText('Dossier 17').first()).toBeVisible();
});

test('fiche : un chapitre lu jusqu\'au bout compte comme lu (compteur + coche)', async ({ page }) => {
  const sara = await db().user.findUniqueOrThrow({ where: { email: 'sara.demo@plume.app' } });
  const story = await db().story.findFirstOrThrow({ where: { title: 'Dossier 17' }, include: { chapters: true } });
  await db().readingProgress.deleteMany({ where: { userId: sara.id } });
  await db().chapterRead.deleteMany({ where: { userId: sara.id } });
  await db().readingHistory.deleteMany({ where: { userId: sara.id } });
  await login(page, 'sara.demo@plume.app', DEMO_PASSWORD);
  await page.getByRole('button', { name: /Découvrir Dossier 17/ }).first().click();
  await expect(page.getByText(/Lus\s*:\s*0\//)).toBeVisible();

  await page.getByRole('button', { name: 'Commencer la lecture' }).click();
  await expect(page.locator('#reader-back-btn')).toBeVisible();
  // Lecture jusqu'au bout du chapitre 1 (défilement complet).
  for (let i = 0; i < 6; i += 1) {
    await page.mouse.wheel(0, 4000);
    await page.waitForTimeout(400);
  }
  await expect.poll(async () => db().chapterRead.count({ where: { userId: sara.id } })).toBeGreaterThan(0);

  await page.locator('#reader-back-btn').click();
  await expect(page.getByText(/Lus\s*:\s*1\//)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Chapitre 1 .*\(lu\)$/ })).toBeVisible();

  // Après rechargement (hydratation serveur + cache de démarrage) : toujours lu.
  await page.goto('/');
  // Récit commencé : la lecture est reprise ; le retour mène à la fiche.
  const back = page.locator('#reader-back-btn');
  await expect(back.or(page.getByRole('button', { name: /Découvrir Dossier 17/ }).first())).toBeVisible();
  if (!(await back.isVisible())) await page.getByRole('button', { name: /Découvrir Dossier 17/ }).first().click();
  await back.click();
  await expect(page.getByText(/Lus\s*:\s*1\//)).toBeVisible();
});

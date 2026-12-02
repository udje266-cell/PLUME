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

import { expect, test } from '@playwright/test';
import { register, uniqueUser } from './helpers';
import { db } from './db';

test('création d’une œuvre, d’un chapitre et publication', async ({ page }) => {
  const user = uniqueUser('autrice');
  await register(page, user, 'Auteur');
  await page.locator('#nav-tab-write').click();
  await page.locator('#add-first-book-studio').click();
  await page.locator('#create-story-title').fill('Les Ailes de Verre');
  await page.locator('#create-story-description').fill('Une plume de verre traverse les saisons pour retrouver la voix perdue de sa ville.');
  await page.getByRole('button', { name: 'Fantasy', exact: true }).click();
  await page.locator('#submit-story-btn').click();

  // Éditeur du premier chapitre
  await page.getByPlaceholder('Titre du chapitre').fill('Le premier souffle');
  await page.locator('[contenteditable=true]').first().click();
  await page.keyboard.type('Au matin, la ville de verre chantait encore. '.repeat(6));
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByRole('button', { name: /^Retour/ }).first().click();

  // Mise en ligne depuis le studio
  await page.locator('[id^="publish-toggle-"]').first().click();

  await expect.poll(async () => (await db().story.findFirst({ where: { title: 'Les Ailes de Verre' } }))?.status).toBe('PUBLIE');
  const story = await db().story.findFirst({ where: { title: 'Les Ailes de Verre' }, include: { chapters: true } });
  expect(story?.chapters.some((c) => c.title === 'Le premier souffle')).toBe(true);
});

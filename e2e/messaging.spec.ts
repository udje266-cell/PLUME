import { expect, test } from '@playwright/test';
import { login } from './helpers';
import { DEMO_PASSWORD, db } from './db';

test('message privé entre deux comptes', async ({ browser }) => {
  const [theo, elena] = await Promise.all([
    db().user.findUniqueOrThrow({ where: { email: 'theo.demo@plume.app' } }),
    db().user.findUniqueOrThrow({ where: { email: 'elena.demo@plume.app' } }),
  ]);
  // La recherche de destinataire porte sur les amis : on crée l'amitié en base.
  await db().friendship.deleteMany({ where: { OR: [{ requesterId: theo.id, receiverId: elena.id }, { requesterId: elena.id, receiverId: theo.id }] } });
  await db().friendship.create({ data: { requesterId: theo.id, receiverId: elena.id, status: 'ACCEPTED' } });

  const text = `Bonjour Elena ${Date.now()}`;
  const sender = await (await browser.newContext()).newPage();
  await login(sender, 'theo.demo@plume.app', DEMO_PASSWORD);
  await sender.locator('#nav-tab-messages').click();
  await sender.getByRole('button', { name: 'Démarrer une discussion' }).first().click();
  await sender.getByLabel('Rechercher un destinataire').fill('Elena');
  await sender.getByRole('button', { name: /Elena_Verne/ }).first().click();
  await sender.getByPlaceholder('Écris ton message…').fill(text);
  await sender.getByRole('button', { name: 'Envoyer le message' }).click();
  await expect.poll(async () => db().message.count({ where: { senderId: theo.id, content: text } })).toBe(1);

  const receiver = await (await browser.newContext()).newPage();
  await login(receiver, 'elena.demo@plume.app', DEMO_PASSWORD);
  await receiver.locator('#nav-tab-messages').click();
  await receiver.getByText('Theo_M').first().click();
  await expect(receiver.getByRole('paragraph').filter({ hasText: text }).first()).toBeVisible();

  // Notification stockée avec son modèle traduisible.
  const notif = await db().notification.findFirst({ where: { userId: elena.id, type: 'MESSAGE' }, orderBy: { createdAt: 'desc' } });
  expect(notif?.params).toMatchObject({ key: 'message', vars: { actor: 'Theo_M' } });
});

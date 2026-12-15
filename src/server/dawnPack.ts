/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pack Premiere aube : offert par un administrateur aux testeurs beta.
 * L'admin choisit le destinataire ; celui-ci recoit les 5 objets du pack et un
 * message de PLUME (compte systeme, icone de l'app) qui lui dit ou les trouver.
 * Le compte PLUME ne se connecte jamais, n'apparait pas dans la recherche et
 * ne recoit pas de reponses.
 */
import type { Express, RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Server } from 'socket.io';
import { DAWN_PACK } from '../utils/shopCatalog';
import { matchNotificationLocale, notificationContent, type NotificationLocale } from './notificationTemplates';

import { PLUME_SYSTEM_ID } from '../utils/systemAccount';

export { PLUME_SYSTEM_ID };
export const PLUME_SYSTEM_NAME = 'PLUME';
const PLUME_SYSTEM_AVATAR = '/plume-icon.png';
const PLUME_SYSTEM_EMAIL = 'systeme@plume.invalid';

/** Le cadre sert de temoin : qui l'a recu possede le pack. */
export const DAWN_PACK_MARKER = 'frame_dawn';

const DAWN_MESSAGES: Record<NotificationLocale, (name: string) => string> = {
  fr: (n) => `Bonjour ${n} ! Tu fais partie des premiers à avoir cru en PLUME, et on tenait à te dire merci.\n\nLe pack Première aube est à toi : un cadre, une bannière de commentaire, une carte de message, une couleur de pseudo et la liseuse Première aube. Tu le trouves dans Paramètres > Récompenses.\n\nMerci d'avoir été là dès le début.\nL'équipe PLUME`,
  en: (n) => `Hi ${n}! You were one of the first to believe in PLUME, and we wanted to say thank you.\n\nThe First Dawn pack is yours: a frame, a comment banner, a message card, a name color and the First Dawn reader theme. You'll find it in Settings > Rewards.\n\nThank you for being here from the start.\nThe PLUME team`,
  es: (n) => `¡Hola, ${n}! Fuiste de los primeros en creer en PLUME y queríamos darte las gracias.\n\nEl pack Primera alba es tuyo: un marco, un banner de comentario, una tarjeta de mensaje, un color de nombre y el lector Primera alba. Lo encontrarás en Ajustes > Recompensas.\n\nGracias por estar aquí desde el principio.\nEl equipo de PLUME`,
  pt: (n) => `Olá, ${n}! Você foi uma das primeiras pessoas a acreditar no PLUME, e queríamos te agradecer.\n\nO pack Primeira aurora é seu: uma moldura, um banner de comentário, um cartão de mensagem, uma cor de nome e o leitor Primeira aurora. Você encontra tudo em Configurações > Recompensas.\n\nObrigado por estar aqui desde o começo.\nA equipe PLUME`,
  de: (n) => `Hallo ${n}! Du gehörst zu den Ersten, die an PLUME geglaubt haben, und dafür möchten wir dir danken.\n\nDas Paket Erstes Morgenrot gehört dir: ein Rahmen, ein Kommentarbanner, eine Nachrichtenkarte, eine Namensfarbe und der Leser Erstes Morgenrot. Du findest es unter Einstellungen > Belohnungen.\n\nDanke, dass du von Anfang an dabei warst.\nDein PLUME-Team`,
  ar: (n) => `مرحبًا ${n}! كنت من أوائل من آمنوا بـ PLUME، وأردنا أن نشكرك.\n\nحزمة «الفجر الأول» أصبحت لك: إطار، ولافتة تعليق، وبطاقة رسائل، ولون للاسم، وقارئ «الفجر الأول». ستجدها في الإعدادات > المكافآت.\n\nشكرًا لأنك كنت معنا منذ البداية.\nفريق PLUME`,
};

/** Texte du message de PLUME, dans la langue du destinataire (francais par defaut). */
export function dawnPackMessage(username: string, locale?: string | null): string {
  const lang = matchNotificationLocale(locale ?? '') ?? 'fr';
  return DAWN_MESSAGES[lang](username);
}

/** Cree (ou remet a jour) le compte systeme PLUME. Idempotent. */
export async function ensurePlumeSystemUser(prisma: PrismaClient) {
  const fixed = { avatar: PLUME_SYSTEM_AVATAR, isVerified: true, emailVerified: true, allowMessages: false, passwordHash: null, role: 'Systeme', bio: 'Compte officiel de PLUME.' };
  try {
    return await prisma.user.upsert({
      where: { id: PLUME_SYSTEM_ID },
      update: fixed,
      create: { id: PLUME_SYSTEM_ID, username: PLUME_SYSTEM_NAME, email: PLUME_SYSTEM_EMAIL, signupCompleted: true, ...fixed },
    });
  } catch (e: any) {
    // Pseudo deja pris par un vrai compte : on garde un nom tres proche.
    if (e?.code !== 'P2002') throw e;
    return prisma.user.upsert({
      where: { id: PLUME_SYSTEM_ID },
      update: fixed,
      create: { id: PLUME_SYSTEM_ID, username: 'Equipe PLUME', email: PLUME_SYSTEM_EMAIL, signupCompleted: true, ...fixed },
    });
  }
}

interface DawnDeps {
  app: Express;
  prisma: PrismaClient;
  requireAuth: RequestHandler;
  io: Server;
  isAdmin: (user: any) => boolean;
  notifyUser: (userId: string, notification: any) => void;
  hydrate: (prisma: PrismaClient, messages: any[]) => Promise<any[]>;
  userSelect: Record<string, true>;
}

export function registerDawnPackRoutes({ app, prisma, requireAuth, io, isAdmin, notifyUser, hydrate, userSelect }: DawnDeps) {
  // Liste des comptes qui ont recu le pack (plus recents d'abord).
  app.get('/api/admin/dawn-pack', requireAuth, async (req: any, res) => {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Action interdite.' });
    try {
      const rows = await prisma.userItem.findMany({
        where: { itemId: DAWN_PACK_MARKER },
        orderBy: { createdAt: 'desc' },
        take: 500,
        select: { createdAt: true, user: { select: { id: true, username: true, avatar: true } } },
      });
      res.json({ recipients: rows.map((r) => ({ ...r.user, grantedAt: r.createdAt })) });
    } catch (error) {
      console.error('[ADMIN:dawn-pack]', error);
      res.status(500).json({ error: 'Erreur lors du chargement.' });
    }
  });

  // Offrir le pack a un compte + message de PLUME.
  app.post('/api/admin/dawn-pack', requireAuth, async (req: any, res) => {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Action interdite.' });
    const userId = typeof req.body?.userId === 'string' ? req.body.userId : '';
    if (!userId || userId === PLUME_SYSTEM_ID) return res.status(400).json({ error: 'Destinataire invalide.' });
    try {
      const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, username: true, locale: true, isBanned: true } });
      if (!target) return res.status(404).json({ error: 'Utilisateur introuvable.' });
      if (target.isBanned) return res.status(400).json({ error: 'Ce compte est suspendu.' });

      const already = await prisma.userItem.findUnique({ where: { userId_itemId: { userId, itemId: DAWN_PACK_MARKER } } });
      if (already) return res.status(409).json({ error: 'Ce compte a deja le pack.' });
      // skipDuplicates : un double clic ne cree rien la seconde fois, donc pas de second message.
      const created = await prisma.userItem.createMany({ data: DAWN_PACK.map((itemId) => ({ userId, itemId })), skipDuplicates: true });
      if (created.count === 0) return res.status(409).json({ error: 'Ce compte a deja le pack.' });

      await prisma.adminAuditLog.create({ data: { adminId: req.user.id, action: 'GRANT_DAWN_PACK', targetType: 'user', targetId: userId } }).catch(() => {});

      // Message de PLUME : best-effort, le pack reste offert meme si l'envoi echoue.
      let messageSent = false;
      try {
        const system = await ensurePlumeSystemUser(prisma);
        const existing = await prisma.conversation.findFirst({
          where: { AND: [{ participants: { some: { id: system.id } } }, { participants: { some: { id: userId } } }], participants: { every: { id: { in: [system.id, userId] } } } },
          include: { participants: { select: userSelect } },
          orderBy: { updatedAt: 'desc' },
        });
        const conversation = existing ?? await prisma.conversation.create({
          data: { requestStatus: 'NONE', participants: { connect: [{ id: system.id }, { id: userId }] } },
          include: { participants: { select: userSelect } },
        });
        if (!existing) io.to(`user:${userId}`).emit('conversation_created', conversation);

        const content = dawnPackMessage(target.username, target.locale);
        const message = await prisma.message.create({
          data: { conversationId: conversation.id, senderId: system.id, content, isDelivered: false, isRead: false },
          include: { sender: { select: userSelect }, reactions: true },
        });
        await prisma.conversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });
        const preview = content.split('\n')[0].slice(0, 140);
        const notification = await prisma.notification.create({
          data: {
            userId,
            type: 'MESSAGE' as any,
            ...notificationContent('message', { actor: system.username, preview }),
            data: { actorId: system.id, actorName: system.username, actorAvatar: system.avatar || '', conversationId: conversation.id, excerpt: preview } as any,
          },
        });
        notifyUser(userId, notification);
        const [serialized] = await hydrate(prisma, [message]);
        io.to(`user:${userId}`).emit('new_message', serialized);
        messageSent = true;
      } catch (error) {
        console.error('[ADMIN:dawn-pack:message]', error);
      }

      res.status(201).json({ ok: true, messageSent, recipient: { id: target.id, username: target.username } });
    } catch (error) {
      console.error('[ADMIN:dawn-pack]', error);
      res.status(500).json({ error: "Le pack n'a pas pu etre offert." });
    }
  });
}

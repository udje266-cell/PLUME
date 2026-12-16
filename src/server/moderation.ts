/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MODERATION (administrateur), dans le respect de la politique de
 * confidentialite :
 *  - chaque action est JOURNALISEE (qui, quoi, sur qui, pourquoi) sans jamais
 *    copier le contenu des messages ;
 *  - les messages prives ne sont visibles QUE par l'extrait signale ;
 *  - les sanctions sont graduees, motivees, notifiees, et contestables ;
 *  - un contenu retire est masque (reversible), jamais reecrit.
 */

import type { Express, RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';

export const SANCTION_TYPES = ['WARNING', 'RESTRICT_DM', 'RESTRICT_COMMENT', 'RESTRICT_PUBLISH', 'SUSPENSION', 'BAN'] as const;
export type SanctionType = (typeof SANCTION_TYPES)[number];
export const REPORT_TARGETS = ['COMMENT', 'REPLY', 'MESSAGE', 'GROUP_MESSAGE', 'STORY', 'CHAPTER', 'USER'] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];
export type Restriction = 'dm' | 'comment' | 'publish';
export interface Switches { signups: boolean; messages: boolean; publishing: boolean }

const MAX_REASON = 500;
const MAX_TEXT = 2000;
const SNAPSHOT_MAX = 1000;
const SETTINGS_TTL_MS = 30_000;

/** Duree d'une sanction (jours) -> date de fin ; null = definitive. */
export function sanctionExpiry(days: unknown, now = Date.now()): Date | null {
  const n = Number(days);
  return Number.isFinite(n) && n > 0 ? new Date(now + Math.min(n, 3650) * 86_400_000) : null;
}

/** Sanction encore en vigueur ? */
export function isActive(s: { liftedAt: Date | null; expiresAt: Date | null }, now = Date.now()): boolean {
  return !s.liftedAt && (!s.expiresAt || s.expiresAt.getTime() > now);
}

/** Une restriction ciblee (ou une suspension) bloque-t-elle cette action ? */
export function blocks(types: string[], what: Restriction): boolean {
  if (types.includes('SUSPENSION') || types.includes('BAN')) return true;
  const map: Record<Restriction, string> = { dm: 'RESTRICT_DM', comment: 'RESTRICT_COMMENT', publish: 'RESTRICT_PUBLISH' };
  return types.includes(map[what]);
}

/** Filtre de mots/liens : renvoie le premier terme interdit trouve, sinon null. */
export function matchBlocked(text: string, words: string[]): string | null {
  const low = ` ${text.toLowerCase()} `;
  for (const raw of words) {
    const w = raw.trim().toLowerCase();
    if (!w) continue;
    // Domaine/lien : simple inclusion ; mot : frontieres de mot.
    if (w.includes('.') || w.includes('/')) { if (low.includes(w)) return raw; continue; }
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}\\p{N}]|$)`, 'u');
    if (re.test(low)) return raw;
  }
  return null;
}

interface Deps {
  prisma: PrismaClient;
  requireAuth: RequestHandler;
  isAdminUser: (u: any) => boolean;
  notify: (userId: string, n: unknown) => void;
}

export function createModeration({ prisma, requireAuth, isAdminUser, notify }: Deps) {
  // ---------- reglages (cache court) ----------
  let cache: { at: number; switches: Switches; words: string[] } | null = null;
  async function settings() {
    if (cache && Date.now() - cache.at < SETTINGS_TTL_MS) return cache;
    let rows: Array<{ key: string; value: unknown }> = [];
    try { rows = (await prisma.appSetting.findMany({ where: { key: { in: ['switches', 'blockedWords'] } } })) || []; } catch { rows = []; }
    const sw = (rows.find((r) => r.key === 'switches')?.value || {}) as Partial<Switches>;
    const words = (rows.find((r) => r.key === 'blockedWords')?.value || []) as unknown;
    cache = {
      at: Date.now(),
      switches: { signups: sw.signups !== false, messages: sw.messages !== false, publishing: sw.publishing !== false },
      words: Array.isArray(words) ? words.map(String).slice(0, 500) : [],
    };
    return cache;
  }

  // ---------- journal ----------
  async function audit(adminId: string, action: string, targetType: string, targetId: string, reason?: string | null) {
    await prisma.adminAuditLog.create({ data: { adminId, action, targetType, targetId, reason: reason ? reason.slice(0, MAX_REASON) : null } }).catch(() => {});
  }

  async function activeTypes(userId: string): Promise<string[]> {
    try {
      const rows = await prisma.sanction.findMany({ where: { userId, liftedAt: null }, select: { type: true, expiresAt: true, liftedAt: true } });
      return (rows || []).filter((r) => isActive(r)).map((r) => r.type);
    } catch { return []; } // la moderation ne doit jamais casser l'appli
  }

  /** A appeler dans une route d'ecriture : true si l'action est bloquee (reponse deja envoyee). */
  async function guard(req: any, res: any, what: Restriction): Promise<boolean> {
    const types = await activeTypes(req.user.id);
    if (blocks(types, what)) { res.status(403).json({ error: 'Cette action est restreinte sur ton compte par la moderation.', code: 'SANCTION' }); return true; }
    const s = await settings();
    if (what === 'dm' && !s.switches.messages) { res.status(503).json({ error: 'Les messages sont momentanement suspendus.', code: 'SWITCH' }); return true; }
    if (what === 'publish' && !s.switches.publishing) { res.status(503).json({ error: 'La publication est momentanement suspendue.', code: 'SWITCH' }); return true; }
    return false;
  }

  /** Texte interdit par le filtre ? (reponse envoyee si oui) */
  async function filterText(res: any, text: string): Promise<boolean> {
    const hit = matchBlocked(text || '', (await settings()).words);
    if (hit) { res.status(400).json({ error: 'Ce message contient un terme non autorise.', code: 'BLOCKED_WORD' }); return true; }
    return false;
  }

  async function signupsOpen(): Promise<boolean> { return (await settings()).switches.signups; }

  /** Suspension en cours : bloque toute ecriture sauf contestation / deconnexion. */
  async function suspended(userId: string): Promise<boolean> {
    const t = await activeTypes(userId);
    return t.includes('SUSPENSION');
  }

  async function notifySanction(userId: string, title: string, message: string, data: Record<string, unknown>) {
    try {
      const n = await prisma.notification.create({ data: { userId, type: 'MODERATION', title, message, data: data as any } });
      notify(userId, n);
    } catch { /* la notification ne bloque jamais la sanction */ }
  }

  function admin(req: any, res: any): boolean {
    if (!isAdminUser(req.user)) { res.status(403).json({ error: 'Action interdite.' }); return false; }
    return true;
  }
  const str = (v: unknown, max = MAX_REASON) => String(v ?? '').trim().slice(0, max);

  function register(app: Express) {
    // ===== Cote membre =====
    // Signaler un contenu precis. Pour un message, seul l'extrait signale est conserve.
    app.post('/api/reports', requireAuth, async (req: any, res) => {
      try {
        const targetType = String(req.body?.targetType || '') as ReportTarget;
        const targetId = str(req.body?.targetId, 100);
        const reason = str(req.body?.reason);
        if (!REPORT_TARGETS.includes(targetType) || !targetId || !reason) return res.status(400).json({ error: 'Signalement invalide.' });
        let snapshot: string | null = null;
        let targetUserId: string | null = null;
        if (targetType === 'COMMENT') {
          const c = await prisma.comment.findUnique({ where: { id: targetId }, select: { content: true, userId: true } });
          if (!c) return res.status(404).json({ error: 'Introuvable.' });
          snapshot = c.content; targetUserId = c.userId;
        } else if (targetType === 'REPLY') {
          const c = await prisma.commentReply.findUnique({ where: { id: targetId }, select: { content: true, userId: true } });
          if (!c) return res.status(404).json({ error: 'Introuvable.' });
          snapshot = c.content; targetUserId = c.userId;
        } else if (targetType === 'MESSAGE') {
          const m = await prisma.message.findUnique({ where: { id: targetId }, select: { content: true, senderId: true, conversation: { select: { participants: { select: { id: true } } } } } });
          // Seul un participant peut signaler, et uniquement un message qu'il a recu.
          if (!m || m.senderId === req.user.id || !m.conversation.participants.some((p) => p.id === req.user.id)) return res.status(404).json({ error: 'Introuvable.' });
          snapshot = m.content; targetUserId = m.senderId;
        } else if (targetType === 'GROUP_MESSAGE') {
          const m = await prisma.groupMessage.findUnique({ where: { id: targetId }, select: { content: true, senderId: true, groupId: true } });
          if (!m || m.senderId === req.user.id) return res.status(404).json({ error: 'Introuvable.' });
          const member = await prisma.groupMember.findFirst({ where: { groupId: m.groupId, userId: req.user.id }, select: { id: true } });
          if (!member) return res.status(404).json({ error: 'Introuvable.' });
          snapshot = m.content; targetUserId = m.senderId;
        } else if (targetType === 'STORY') {
          const s = await prisma.story.findUnique({ where: { id: targetId }, select: { title: true, authorId: true } });
          if (!s) return res.status(404).json({ error: 'Introuvable.' });
          snapshot = s.title; targetUserId = s.authorId;
        } else if (targetType === 'CHAPTER') {
          // Signalement d'une musique (OST) envoyee par l'auteur du chapitre.
          const c = await prisma.chapter.findUnique({ where: { id: targetId }, select: { title: true, soundtrack: true, story: { select: { authorId: true, title: true } } } });
          if (!c) return res.status(404).json({ error: 'Introuvable.' });
          const audio = (Array.isArray(c.soundtrack) ? c.soundtrack : []).filter((x: any) => x?.source === 'audio').map((x: any) => String(x.ref));
          snapshot = `${c.story.title} — ${c.title}\n${audio.join('\n')}`; targetUserId = c.story.authorId;
        } else {
          const u = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true, username: true, bio: true } });
          if (!u || u.id === req.user.id) return res.status(404).json({ error: 'Introuvable.' });
          snapshot = `${u.username}\n${u.bio || ''}`; targetUserId = u.id;
        }
        await prisma.contentReport.upsert({
          where: { reporterId_targetType_targetId: { reporterId: req.user.id, targetType, targetId } },
          update: { reason, status: 'OPEN' },
          create: { reporterId: req.user.id, targetType, targetId, targetUserId, reason, snapshot: snapshot ? snapshot.slice(0, SNAPSHOT_MAX) : null },
        });
        res.json({ ok: true });
      } catch (error) {
        console.error('[REPORT]', error);
        res.status(500).json({ error: 'Erreur lors du signalement.' });
      }
    });

    // Mes sanctions (pour les afficher et les contester).
    app.get('/api/me/moderation', requireAuth, async (req: any, res) => {
      try {
        const rows = await prisma.sanction.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 20, include: { appeals: { select: { id: true, status: true, decisionNote: true } } } });
        res.json({ sanctions: rows.map((s) => ({ id: s.id, type: s.type, reason: s.reason, expiresAt: s.expiresAt, createdAt: s.createdAt, active: isActive(s), acknowledged: !!s.acknowledgedAt, appeal: s.appeals[0] || null })) });
      } catch (error) {
        console.error('[MODERATION:me]', error);
        res.status(500).json({ error: 'Erreur.' });
      }
    });
    app.post('/api/me/moderation/:id/ack', requireAuth, async (req: any, res) => {
      await prisma.sanction.updateMany({ where: { id: req.params.id, userId: req.user.id, acknowledgedAt: null }, data: { acknowledgedAt: new Date() } }).catch(() => {});
      res.json({ ok: true });
    });
    app.post('/api/appeals', requireAuth, async (req: any, res) => {
      try {
        const text = str(req.body?.text, MAX_TEXT);
        const sanction = await prisma.sanction.findFirst({ where: { id: String(req.body?.sanctionId || ''), userId: req.user.id } });
        if (!sanction || !text) return res.status(400).json({ error: 'Contestation invalide.' });
        const open = await prisma.appeal.findFirst({ where: { sanctionId: sanction.id, status: 'OPEN' } });
        if (open) return res.status(409).json({ error: 'Une contestation est deja en cours.' });
        await prisma.appeal.create({ data: { userId: req.user.id, sanctionId: sanction.id, text } });
        res.json({ ok: true });
      } catch (error) {
        console.error('[APPEAL]', error);
        res.status(500).json({ error: 'Erreur.' });
      }
    });

    // Annonces actives (tout le monde).
    app.get('/api/announcements', async (_req, res) => {
      try {
        const rows = await prisma.announcement.findMany({ where: { active: true }, orderBy: { createdAt: 'desc' }, take: 3, select: { id: true, title: true, body: true, createdAt: true } });
        res.json({ announcements: rows });
      } catch { res.json({ announcements: [] }); }
    });

    // ===== Administrateur =====
    app.get('/api/admin/reports', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const status = ['OPEN', 'RESOLVED', 'DISMISSED'].includes(String(req.query.status)) ? String(req.query.status) : 'OPEN';
      const rows = await prisma.contentReport.findMany({ where: { status }, orderBy: { createdAt: 'desc' }, take: 100 });
      const ids = Array.from(new Set(rows.map((r) => r.targetUserId).filter(Boolean) as string[]));
      const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, username: true, avatar: true } });
      const byId = new Map(users.map((u) => [u.id, u]));
      // L'identite du signaleur n'est pas exposee (protection des signaleurs).
      res.json({ reports: rows.map((r) => ({ id: r.id, targetType: r.targetType, targetId: r.targetId, reason: r.reason, snapshot: r.snapshot, status: r.status, resolution: r.resolution, createdAt: r.createdAt, target: r.targetUserId ? byId.get(r.targetUserId) || null : null })) });
      await audit(req.user.id, 'VIEW_REPORTS', 'REPORT', status);
    });
    app.post('/api/admin/reports/:id/resolve', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const status = req.body?.dismiss ? 'DISMISSED' : 'RESOLVED';
      const resolution = str(req.body?.note);
      const r = await prisma.contentReport.updateMany({ where: { id: req.params.id }, data: { status, resolution, resolvedBy: req.user.id, resolvedAt: new Date() } });
      if (!r.count) return res.status(404).json({ error: 'Introuvable.' });
      await audit(req.user.id, status === 'DISMISSED' ? 'DISMISS_REPORT' : 'RESOLVE_REPORT', 'REPORT', req.params.id, resolution);
      res.json({ ok: true });
    });

    // Recherche de membres (pseudo seulement, jamais d'e-mail).
    app.get('/api/admin/members', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const q = str(req.query.q, 60);
      const rows = await prisma.user.findMany({
        where: q ? { username: { contains: q, mode: 'insensitive' } } : {},
        orderBy: { createdAt: 'desc' }, take: 30,
        select: { id: true, username: true, avatar: true, role: true, isBanned: true, createdAt: true },
      });
      res.json({ members: rows });
    });

    // Fiche d'un membre : sanctions, signalements recus, notes. Pas d'e-mail,
    // pas d'historique de lecture, pas de messages.
    app.get('/api/admin/members/:id', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const id = req.params.id;
      const u = await prisma.user.findUnique({ where: { id }, select: { id: true, username: true, avatar: true, bio: true, role: true, isBanned: true, createdAt: true } });
      if (!u) return res.status(404).json({ error: 'Introuvable.' });
      const [sanctions, reports, notes, stories] = await Promise.all([
        prisma.sanction.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' }, take: 50, include: { appeals: true } }),
        prisma.contentReport.findMany({ where: { targetUserId: id }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, targetType: true, reason: true, status: true, createdAt: true } }),
        prisma.moderationNote.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' }, take: 50 }),
        prisma.story.count({ where: { authorId: id } }),
      ]);
      await audit(req.user.id, 'VIEW_MEMBER_FILE', 'USER', id);
      res.json({ member: { ...u, stories }, sanctions: sanctions.map((s) => ({ ...s, active: isActive(s) })), reports, notes });
    });

    app.post('/api/admin/members/:id/sanctions', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const type = String(req.body?.type || '') as SanctionType;
      const reason = str(req.body?.reason);
      if (!SANCTION_TYPES.includes(type) || !reason) return res.status(400).json({ error: 'Type et motif obligatoires.' });
      const target = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, role: true } });
      if (!target) return res.status(404).json({ error: 'Introuvable.' });
      if (isAdminUser(target)) return res.status(400).json({ error: "Impossible de sanctionner un administrateur." });
      const expiresAt = type === 'BAN' || type === 'WARNING' ? null : sanctionExpiry(req.body?.days);
      const s = await prisma.sanction.create({ data: { userId: target.id, type, reason, expiresAt, createdBy: req.user.id } });
      if (type === 'BAN') {
        await prisma.user.update({ where: { id: target.id }, data: { isBanned: true, tokenVersion: { increment: 1 } } as any }).catch(() => {});
      }
      await audit(req.user.id, `SANCTION_${type}`, 'USER', target.id, reason);
      await notifySanction(target.id, 'Message de la modération', reason, { sanctionId: s.id, sanctionType: type, expiresAt });
      res.json({ ok: true, sanction: s });
    });
    app.post('/api/admin/sanctions/:id/lift', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const s = await prisma.sanction.findUnique({ where: { id: req.params.id } });
      if (!s) return res.status(404).json({ error: 'Introuvable.' });
      await prisma.sanction.update({ where: { id: s.id }, data: { liftedAt: new Date() } });
      if (s.type === 'BAN') await prisma.user.update({ where: { id: s.userId }, data: { isBanned: false } }).catch(() => {});
      await audit(req.user.id, 'LIFT_SANCTION', 'USER', s.userId, str(req.body?.reason));
      await notifySanction(s.userId, 'Message de la modération', 'Une restriction de ton compte a été levée.', { sanctionId: s.id, lifted: true });
      res.json({ ok: true });
    });

    // Profil inapproprie : remise par defaut, sans bannir.
    app.post('/api/admin/members/:id/reset-profile', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const fields = Array.isArray(req.body?.fields) ? (req.body.fields as string[]) : [];
      const reason = str(req.body?.reason);
      if (!reason || !fields.length) return res.status(400).json({ error: 'Champs et motif obligatoires.' });
      const data: Record<string, unknown> = {};
      if (fields.includes('username')) data.username = `lecteur_${req.params.id.slice(-6)}`;
      if (fields.includes('avatar')) data.avatar = null;
      if (fields.includes('banner')) data.banner = null;
      if (fields.includes('bio')) data.bio = '';
      await prisma.user.update({ where: { id: req.params.id }, data: data as any });
      await audit(req.user.id, `RESET_PROFILE:${Object.keys(data).join(',')}`, 'USER', req.params.id, reason);
      await notifySanction(req.params.id, 'Message de la modération', `Ton profil a été modifié par la modération : ${reason}`, { reset: Object.keys(data) });
      res.json({ ok: true });
    });

    app.post('/api/admin/members/:id/notes', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const text = str(req.body?.text, MAX_TEXT);
      if (!text) return res.status(400).json({ error: 'Note vide.' });
      const n = await prisma.moderationNote.create({ data: { userId: req.params.id, adminId: req.user.id, text } });
      await audit(req.user.id, 'ADD_NOTE', 'USER', req.params.id);
      res.json({ ok: true, note: n });
    });

    // Retrait reversible d'un contenu (masque, jamais reecrit).
    app.post('/api/admin/content/:type/:id/:op', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const { type, id, op } = req.params;
      const remove = op === 'remove';
      const reason = str(req.body?.reason);
      if (remove && !reason) return res.status(400).json({ error: 'Motif obligatoire.' });
      let ownerId: string | null = null;
      if (type === 'story') {
        const s = await prisma.story.update({ where: { id }, data: { removedAt: remove ? new Date() : null, removedReason: remove ? reason : null, status: remove ? 'BROUILLON' : 'PUBLIE' } as any, select: { authorId: true } }).catch(() => null);
        ownerId = s?.authorId || null;
      } else if (type === 'comment') {
        const c = await prisma.comment.update({ where: { id }, data: { removedAt: remove ? new Date() : null } as any, select: { userId: true } }).catch(() => null);
        ownerId = c?.userId || null;
      } else if (type === 'music' && remove) {
        // Retire les fichiers audio de l'auteur (les liens YouTube/Spotify et ambiances restent).
        const c = await prisma.chapter.findUnique({ where: { id }, select: { soundtrack: true, story: { select: { authorId: true } } } }).catch(() => null);
        if (c) {
          const kept = (Array.isArray(c.soundtrack) ? c.soundtrack : []).filter((x: any) => x?.source !== 'audio');
          await prisma.chapter.update({ where: { id }, data: { soundtrack: kept.length ? kept : null } as any }).catch(() => null);
          ownerId = c.story.authorId;
        }
      } else return res.status(400).json({ error: 'Type invalide.' });
      if (!ownerId) return res.status(404).json({ error: 'Introuvable.' });
      await audit(req.user.id, `${remove ? 'REMOVE' : 'RESTORE'}_${type.toUpperCase()}`, type.toUpperCase(), id, reason);
      if (remove) await notifySanction(ownerId, 'Message de la modération', `Un de tes contenus a été retiré : ${reason}`, { contentType: type, contentId: id });
      res.json({ ok: true });
    });

    // Classer une histoire « adulte » au lieu de la retirer.
    app.post('/api/admin/stories/:id/age-rating', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const rating = String(req.body?.rating || '');
      if (!['ALL', '12', '16', '18'].includes(rating)) return res.status(400).json({ error: 'Classement invalide.' });
      const s = await prisma.story.update({ where: { id: req.params.id }, data: { ageRating: rating }, select: { authorId: true } }).catch(() => null);
      if (!s) return res.status(404).json({ error: 'Introuvable.' });
      await audit(req.user.id, `AGE_RATING_${rating}`, 'STORY', req.params.id, str(req.body?.reason));
      await notifySanction(s.authorId, 'Message de la modération', `Le classement d'âge de ton histoire a été changé (${rating}+).`, { storyId: req.params.id });
      res.json({ ok: true });
    });

    // Contestations.
    app.get('/api/admin/appeals', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const rows = await prisma.appeal.findMany({ where: { status: 'OPEN' }, orderBy: { createdAt: 'asc' }, take: 100, include: { sanction: true } });
      const users = await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.userId) } }, select: { id: true, username: true } });
      const byId = new Map(users.map((u) => [u.id, u.username]));
      res.json({ appeals: rows.map((a) => ({ id: a.id, text: a.text, createdAt: a.createdAt, username: byId.get(a.userId) || '?', userId: a.userId, sanction: { id: a.sanction.id, type: a.sanction.type, reason: a.sanction.reason } })) });
    });
    app.post('/api/admin/appeals/:id/decide', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const accept = !!req.body?.accept;
      const note = str(req.body?.note);
      const a = await prisma.appeal.findUnique({ where: { id: req.params.id }, include: { sanction: true } });
      if (!a || a.status !== 'OPEN') return res.status(404).json({ error: 'Introuvable.' });
      await prisma.appeal.update({ where: { id: a.id }, data: { status: accept ? 'ACCEPTED' : 'REJECTED', decisionNote: note, reviewerId: req.user.id, decidedAt: new Date() } });
      if (accept) {
        await prisma.sanction.update({ where: { id: a.sanctionId }, data: { liftedAt: new Date() } });
        if (a.sanction.type === 'BAN') await prisma.user.update({ where: { id: a.userId }, data: { isBanned: false } }).catch(() => {});
      }
      await audit(req.user.id, accept ? 'APPEAL_ACCEPTED' : 'APPEAL_REJECTED', 'USER', a.userId, note);
      await notifySanction(a.userId, 'Message de la modération', accept ? 'Ta contestation a été acceptée.' : `Ta contestation a été refusée${note ? ` : ${note}` : '.'}`, { appealId: a.id });
      res.json({ ok: true });
    });

    // Journal des actions (lecture seule, non modifiable).
    app.get('/api/admin/audit', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const rows = await prisma.adminAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
      const ids = Array.from(new Set(rows.map((r) => r.adminId)));
      const admins = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, username: true } });
      const byId = new Map(admins.map((u) => [u.id, u.username]));
      res.json({ entries: rows.map((r) => ({ ...r, admin: byId.get(r.adminId) || '?' })) });
    });

    // Annonces.
    app.post('/api/admin/announcements', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const title = str(req.body?.title, 120);
      const body = str(req.body?.body, MAX_TEXT);
      if (!title || !body) return res.status(400).json({ error: 'Titre et texte obligatoires.' });
      const a = await prisma.announcement.create({ data: { title, body, createdBy: req.user.id } });
      await audit(req.user.id, 'ANNOUNCE', 'ANNOUNCEMENT', a.id, title);
      res.json({ ok: true, announcement: a });
    });
    app.post('/api/admin/announcements/:id/close', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      await prisma.announcement.updateMany({ where: { id: req.params.id }, data: { active: false } });
      await audit(req.user.id, 'CLOSE_ANNOUNCEMENT', 'ANNOUNCEMENT', req.params.id);
      res.json({ ok: true });
    });
    app.get('/api/admin/announcements', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      res.json({ announcements: await prisma.announcement.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }) });
    });

    // Interrupteurs d'urgence + filtre de mots.
    app.get('/api/admin/settings', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      cache = null;
      const s = await settings();
      res.json({ switches: s.switches, blockedWords: s.words });
    });
    app.post('/api/admin/settings', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      if (req.body?.switches) {
        const sw = req.body.switches;
        const value = { signups: sw.signups !== false, messages: sw.messages !== false, publishing: sw.publishing !== false };
        await prisma.appSetting.upsert({ where: { key: 'switches' }, update: { value }, create: { key: 'switches', value } });
        await audit(req.user.id, `SWITCHES:${JSON.stringify(value)}`, 'SETTINGS', 'switches');
      }
      if (Array.isArray(req.body?.blockedWords)) {
        const words = (req.body.blockedWords as unknown[]).map((w) => String(w).trim()).filter(Boolean).slice(0, 500);
        await prisma.appSetting.upsert({ where: { key: 'blockedWords' }, update: { value: words }, create: { key: 'blockedWords', value: words } });
        await audit(req.user.id, `BLOCKED_WORDS:${words.length}`, 'SETTINGS', 'blockedWords');
      }
      cache = null;
      res.json({ ok: true });
    });

    // Statistiques anonymes de la communaute (agregats uniquement).
    app.get('/api/admin/community-stats', requireAuth, async (req: any, res) => {
      if (!admin(req, res)) return;
      const since = new Date(Date.now() - 30 * 86_400_000);
      const [members, newMembers, stories, comments, openReports, reports30, sanctions30, openAppeals] = await Promise.all([
        prisma.user.count(), prisma.user.count({ where: { createdAt: { gte: since } } }),
        prisma.story.count({ where: { status: 'Publié' } }), prisma.comment.count({ where: { createdAt: { gte: since } } }),
        prisma.contentReport.count({ where: { status: 'OPEN' } }), prisma.contentReport.count({ where: { createdAt: { gte: since } } }),
        prisma.sanction.count({ where: { createdAt: { gte: since } } }), prisma.appeal.count({ where: { status: 'OPEN' } }),
      ]);
      res.json({ members, newMembers, stories, comments, openReports, reports30, sanctions30, openAppeals });
    });
  }

  return { register, guard, filterText, signupsOpen, suspended, audit };
}

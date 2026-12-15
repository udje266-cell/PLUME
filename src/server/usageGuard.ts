/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Branche le compteur d'usage sur le serveur :
 *   - persistance legere (AppSetting `usage`, ecrite au plus toutes les 30 s) ;
 *   - alerte aux administrateurs quand un plafond global approche ;
 *   - route admin /api/admin/usage ;
 *   - envoi d'images SIGNE (/api/uploads/signature) : le secret Cloudinary
 *     reste sur le serveur, chaque envoi est compte et limite par compte.
 */

import { createHash } from 'node:crypto';
import { UsageMeter, limitsFromEnv, parseUsageState, type UsageKind } from './usageMeter';

const FLUSH_MS = 30_000;
const UPLOAD_FOLDER = 'plume';
const UPLOAD_RESOURCES = new Set(['image', 'video', 'raw']);

interface Deps {
  prisma: any;
  requireAuth: (req: any, res: any, next: any) => void;
  isAdminUser: (user: any) => boolean;
  notify: (userId: string, notification: any) => void;
}

export function signCloudinaryParams(params: Record<string, string | number>, secret: string): string {
  const base = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  return createHash('sha1').update(base + secret).digest('hex');
}

export const USAGE_LIMIT_MESSAGES: Record<'user' | 'global', string> = {
  user: 'Limite quotidienne atteinte pour ton compte. Réessaie demain.',
  global: 'Ce service a atteint sa limite du jour. Réessaie demain.',
};

export function createUsageGuard({ prisma, requireAuth, isAdminUser, notify }: Deps) {
  const meter = new UsageMeter(limitsFromEnv(process.env));
  let restored = false;

  const restore = async () => {
    try {
      const row = await prisma.appSetting.findUnique({ where: { key: 'usage' } });
      const saved = parseUsageState(row?.value);
      if (saved) meter.restore(saved);
    } catch { /* base indisponible : on repart de zero */ }
    restored = true;
  };
  const ready = restore();

  const flush = async () => {
    const state = meter.takeDirtyState();
    if (!state) return;
    try {
      await prisma.appSetting.upsert({ where: { key: 'usage' }, update: { value: state }, create: { key: 'usage', value: state } });
    } catch (e: any) {
      console.warn('[usage] persistance', e?.message || e);
    }
  };
  const timer = setInterval(() => { void flush(); }, FLUSH_MS);
  if (typeof timer.unref === 'function') timer.unref();

  const alertAdmins = async (kind: UsageKind) => {
    try {
      const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
      const snap = meter.snapshot().kinds.find((k) => k.kind === kind);
      const message = `Quota « ${kind} » à ${snap?.used}/${snap?.global} aujourd'hui.`;
      for (const a of admins) {
        const n = await prisma.notification.create({ data: { userId: a.id, type: 'MODERATION', title: 'Quota bientôt atteint', message } }).catch(() => null);
        notify(a.id, n || { type: 'MODERATION', message });
      }
      console.warn('[usage] alerte', message);
    } catch (e: any) {
      console.warn('[usage] alerte admin', e?.message || e);
    }
  };

  /** Reserve des unites ; renvoie un message d'erreur si refuse, sinon null. */
  const take = (kind: UsageKind, user: { id: string; role?: string } | null, amount = 1): string | null => {
    const r = meter.take(kind, user?.id || null, amount, !!user && isAdminUser(user));
    if (r.ok === false) return USAGE_LIMIT_MESSAGES[r.scope];
    if (r.alert) void alertAdmins(r.alert);
    return null;
  };
  const refund = (kind: UsageKind, user: { id: string } | null, amount = 1) => meter.refund(kind, user?.id || null, amount);

  /** Middleware express : 429 si le plafond est atteint. */
  const limit = (kind: UsageKind) => (req: any, res: any, next: any) => {
    const err = take(kind, req.user || null);
    if (err) return res.status(429).json({ error: err, quota: true });
    next();
  };

  const signingConfigured = () => !!(cloudName() && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);

  function register(app: any) {
    app.get('/api/admin/usage', requireAuth, async (req: any, res: any) => {
      if (!isAdminUser(req.user)) return res.status(403).json({ error: 'Accès refusé.' });
      await ready;
      res.json({ ...meter.snapshot(), signedUploads: signingConfigured() });
    });

    app.post('/api/uploads/signature', requireAuth, async (req: any, res: any) => {
      if (!signingConfigured()) return res.status(503).json({ error: 'Envoi signé non configuré.', unsigned: true });
      const resource = String(req.body?.resource || 'image');
      if (!UPLOAD_RESOURCES.has(resource)) return res.status(400).json({ error: 'Type de fichier invalide.' });
      await ready;
      const err = take('upload', req.user);
      if (err) return res.status(429).json({ error: err, quota: true });
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = signCloudinaryParams({ folder: UPLOAD_FOLDER, timestamp }, process.env.CLOUDINARY_API_SECRET as string);
      res.json({ cloudName: cloudName(), apiKey: process.env.CLOUDINARY_API_KEY, timestamp, signature, folder: UPLOAD_FOLDER });
    });
  }

  return { take, refund, limit, register, signingConfigured, isRestored: () => restored, flush };
}

function cloudName(): string {
  return process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME || '';
}

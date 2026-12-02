// Garantie du compte ADMINISTRATEUR du propriétaire — implémentation UNIQUE,
// partagée par le serveur (démarrage) et le seed. Données uniquement via
// l'environnement (ADMIN_EMAIL obligatoire, aucune valeur par défaut).
// À la création on pose le profil ; ensuite on ne réécrit QUE l'accès
// (mot de passe, rôle, vérification) — jamais le pseudo/genre/naissance.
import bcrypt from 'bcryptjs';
import type { PrismaClient } from '@prisma/client';

type Env = Record<string, string | undefined>;

export async function ensureAdminAccount(prisma: PrismaClient, env: Env = process.env): Promise<'skipped' | 'ok'> {
  const email = (env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = env.ADMIN_PASSWORD;
  if (!email || !password) return 'skipped';
  const passwordHash = await bcrypt.hash(password, 10);
  const access = { passwordHash, role: 'Administrateur', emailVerified: true, isVerified: true };
  const birth = env.ADMIN_BIRTHDATE ? new Date(env.ADMIN_BIRTHDATE) : null;
  const profile = {
    username: env.ADMIN_USERNAME || 'admin',
    ...(env.ADMIN_GENDER ? { gender: env.ADMIN_GENDER } : {}),
    ...(birth && !Number.isNaN(birth.getTime()) ? { birthDate: birth } : {}),
  };
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    await prisma.user.update({ where: { email }, data: access });
  } else {
    await prisma.user.create({ data: { ...profile, ...access, email, favoriteGenres: '[]', bio: '' } });
  }
  return 'ok';
}

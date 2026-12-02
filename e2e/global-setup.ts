/**
 * Prépare la base de TEST : migrations, vidage complet, seed de démo
 * (prisma/seed.ts, SEED_DEMO=true). Refuse toute base qui ne contient pas
 * « e2e » ou « test » dans son nom (garde-fou contre une base réelle).
 */
import { execSync } from 'node:child_process';
import { DEMO_PASSWORD, E2E_DATABASE_URL, db } from './db';

export default async function globalSetup(): Promise<void> {
  const dbName = new URL(E2E_DATABASE_URL).pathname.slice(1);
  if (!/e2e|test/i.test(dbName)) throw new Error(`Base « ${dbName} » refusée : nom sans e2e/test.`);
  const env = { ...process.env, DATABASE_URL: E2E_DATABASE_URL, DIRECT_URL: E2E_DATABASE_URL };
  execSync('npx prisma migrate deploy', { env, stdio: 'inherit' });
  const tables = await db().$queryRawUnsafe<{ tablename: string }[]>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
  );
  if (tables.length) {
    await db().$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
  }
  await db().$disconnect();
  execSync('npx tsx prisma/seed.ts', {
    env: { ...env, SEED_DEMO: 'true', SEED_DEMO_PASSWORD: DEMO_PASSWORD, ADMIN_EMAIL: '', ADMIN_PASSWORD: '' },
    stdio: 'inherit',
  });
  // Les comptes de démo n'ont pas de date de naissance : on la renseigne pour
  // ne pas ouvrir la fenêtre de bienvenue (âge) dans chaque parcours.
  await db().user.updateMany({ where: { birthDate: null }, data: { birthDate: new Date('1990-05-10') } });
  await db().$disconnect();
}

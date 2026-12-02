/** Accès direct à la base de TEST (lecture du code OTP, vérifications). */
import { PrismaClient } from '@prisma/client';

export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL || 'postgresql://plume:plume@localhost:5432/plume_e2e';

/** Mot de passe des comptes de démo du seed, en base de test uniquement. */
export const DEMO_PASSWORD = 'e2e-demo-password';

let client: PrismaClient | null = null;
export function db(): PrismaClient {
  if (!client) client = new PrismaClient({ datasources: { db: { url: E2E_DATABASE_URL } } });
  return client;
}

export async function readOtp(email: string): Promise<string> {
  for (let i = 0; i < 40; i += 1) {
    const otp = await db().otp.findUnique({ where: { email: email.toLowerCase() } });
    if (otp) return otp.code;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Aucun OTP en base pour ${email}`);
}

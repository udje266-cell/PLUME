/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Plafonds QUOTIDIENS d'usage des services payants ou limites (IA, voix,
 * e-mails, envois de fichiers). Deux niveaux :
 *   - par compte  : un seul membre ne peut pas vider un quota partage ;
 *   - global      : la facture (ou le quota gratuit) ne peut pas exploser.
 * Les compteurs repartent a zero chaque jour (UTC). Au-dela de ALERT_RATIO du
 * plafond global, une alerte unique par jour et par type est emise.
 * Module pur (horloge injectable) : la persistance est geree par l'appelant.
 */

export type UsageKind = 'ai' | 'translate' | 'ttsChars' | 'upload' | 'email';

export interface UsageLimit { perUser: number; global: number }
export type UsageLimits = Record<UsageKind, UsageLimit>;

export const USAGE_KINDS: UsageKind[] = ['ai', 'translate', 'ttsChars', 'upload', 'email'];
export const ALERT_RATIO = 0.8;

/** Valeurs par defaut, modifiables par variables d'environnement USAGE_<KIND>_USER / _GLOBAL. */
export const DEFAULT_LIMITS: UsageLimits = {
  ai: { perUser: 40, global: 1500 },
  translate: { perUser: 20, global: 400 },
  ttsChars: { perUser: 20000, global: 60000 },
  upload: { perUser: 80, global: 4000 },
  // Brevo gratuit : 300 e-mails/jour. Marge de securite.
  email: { perUser: 6, global: 280 },
};

const envKey = (kind: UsageKind) => kind.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase();

export function limitsFromEnv(env: Record<string, string | undefined>): UsageLimits {
  const read = (name: string, fallback: number) => {
    const n = Number(env[name]);
    return Number.isFinite(n) && n >= 0 && env[name] !== '' && env[name] !== undefined ? Math.floor(n) : fallback;
  };
  const out = {} as UsageLimits;
  for (const kind of USAGE_KINDS) {
    const base = DEFAULT_LIMITS[kind];
    out[kind] = {
      perUser: read(`USAGE_${envKey(kind)}_USER`, base.perUser),
      global: read(`USAGE_${envKey(kind)}_GLOBAL`, base.global),
    };
  }
  return out;
}

export interface UsageState {
  day: string;
  global: Partial<Record<UsageKind, number>>;
  users: Record<string, Partial<Record<UsageKind, number>>>;
  alerted: UsageKind[];
}

export type TakeResult = { ok: true; alert?: UsageKind } | { ok: false; scope: 'user' | 'global' };

export const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);

export function emptyState(day: string): UsageState {
  return { day, global: {}, users: {}, alerted: [] };
}

export class UsageMeter {
  private state: UsageState;
  private dirty = false;

  constructor(private limits: UsageLimits, private now: () => number = Date.now, initial?: UsageState | null) {
    const today = utcDay(this.now());
    this.state = initial && initial.day === today ? initial : emptyState(today);
  }

  /** Recharge un etat persiste (ignore s'il date d'un autre jour). */
  restore(saved: UsageState) {
    if (saved.day === utcDay(this.now())) this.state = saved;
  }

  private roll() {
    const today = utcDay(this.now());
    if (this.state.day !== today) {
      this.state = emptyState(today);
      this.dirty = true;
    }
  }

  /**
   * Reserve `amount` unites. Refuse si le plafond du compte ou le plafond global
   * serait depasse. `exemptUser` (admin) n'est soumis qu'au plafond global.
   */
  take(kind: UsageKind, userId: string | null, amount = 1, exemptUser = false): TakeResult {
    this.roll();
    const qty = Math.max(0, Math.ceil(amount));
    const limit = this.limits[kind];
    const globalUsed = this.state.global[kind] || 0;
    const userBucket = userId ? (this.state.users[userId] || {}) : {};
    const userUsed = userBucket[kind] || 0;
    if (userId && !exemptUser && userUsed + qty > limit.perUser) return { ok: false, scope: 'user' };
    if (globalUsed + qty > limit.global) return { ok: false, scope: 'global' };

    this.state = {
      ...this.state,
      global: { ...this.state.global, [kind]: globalUsed + qty },
      users: userId ? { ...this.state.users, [userId]: { ...userBucket, [kind]: userUsed + qty } } : this.state.users,
    };
    this.dirty = true;
    const crossed = globalUsed + qty >= limit.global * ALERT_RATIO && !this.state.alerted.includes(kind);
    if (crossed) {
      this.state = { ...this.state, alerted: [...this.state.alerted, kind] };
      return { ok: true, alert: kind };
    }
    return { ok: true };
  }

  /** Rend des unites reservees (ex. appel en amont echoue). */
  refund(kind: UsageKind, userId: string | null, amount = 1) {
    this.roll();
    const qty = Math.max(0, Math.ceil(amount));
    const g = Math.max(0, (this.state.global[kind] || 0) - qty);
    const bucket = userId ? (this.state.users[userId] || {}) : {};
    this.state = {
      ...this.state,
      global: { ...this.state.global, [kind]: g },
      users: userId ? { ...this.state.users, [userId]: { ...bucket, [kind]: Math.max(0, (bucket[kind] || 0) - qty) } } : this.state.users,
    };
    this.dirty = true;
  }

  snapshot() {
    this.roll();
    return {
      day: this.state.day,
      kinds: USAGE_KINDS.map((kind) => ({
        kind,
        used: this.state.global[kind] || 0,
        global: this.limits[kind].global,
        perUser: this.limits[kind].perUser,
      })),
    };
  }

  /** Etat a persister si modifie depuis le dernier appel, sinon null. */
  takeDirtyState(): UsageState | null {
    if (!this.dirty) return null;
    this.dirty = false;
    return this.state;
  }
}

export function parseUsageState(value: unknown): UsageState | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Partial<UsageState>;
  if (typeof v.day !== 'string' || !v.global || !v.users) return null;
  return { day: v.day, global: v.global, users: v.users, alerted: Array.isArray(v.alerted) ? v.alerted : [] };
}

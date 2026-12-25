import { describe, expect, it, vi } from 'vitest';
import { createNextRunScheduler, MAX_TIMER_MS } from './nextRunScheduler';

const H = 60 * 60 * 1000;

function harness(findNextDue: () => Promise<Date | null>) {
  let clock = 1_000_000;
  const timers: { fn: () => void; ms: number; id: number }[] = [];
  let seq = 0;
  const run = vi.fn(async () => {});
  const scheduler = createNextRunScheduler({
    findNextDue,
    run,
    safetyMs: 6 * H,
    retryMs: 10 * 60 * 1000,
    now: () => clock,
    setTimer: (fn, ms) => { const id = ++seq; timers.push({ fn, ms, id }); return id; },
    clearTimer: (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); },
  });
  return {
    scheduler, run, timers,
    advance: (ms: number) => { clock += ms; },
    now: () => clock,
    fire: async () => { const t = timers.shift(); t?.fn(); await new Promise((r) => setTimeout(r, 0)); },
  };
}

describe('createNextRunScheduler', () => {
  it('publie au demarrage puis dort jusqu a la prochaine echeance', async () => {
    let next: Date | null = null;
    const h = harness(async () => next);
    next = new Date(h.now() + 2 * H);
    await h.scheduler.start();
    expect(h.run).toHaveBeenCalledTimes(1);
    expect(h.scheduler.pendingDelay()).toBe(2 * H);
    expect(h.timers).toHaveLength(1);
  });

  it('sans echeance, ne repasse qu apres le delai de securite', async () => {
    const h = harness(async () => null);
    await h.scheduler.start();
    expect(h.scheduler.pendingDelay()).toBe(6 * H);
  });

  it('plafonne une echeance lointaine au delai de securite', async () => {
    const h = harness(async () => new Date(Date.now() + 365 * 24 * H));
    await h.scheduler.start();
    expect(h.scheduler.pendingDelay()).toBe(6 * H);
    expect(6 * H).toBeLessThan(MAX_TIMER_MS);
  });

  it('une echeance deja passee declenche tout de suite (rattrapage)', async () => {
    const h = harness(async () => new Date(0));
    await h.scheduler.rearm();
    expect(h.scheduler.pendingDelay()).toBe(0);
    await h.fire();
    expect(h.run).toHaveBeenCalledTimes(1);
  });

  it('base injoignable : nouvel essai plus tard, puis reprise normale', async () => {
    let down = true;
    const h = harness(async () => { if (down) throw new Error('P1001'); return new Date(0); });
    await h.scheduler.start();
    expect(h.scheduler.pendingDelay()).toBe(10 * 60 * 1000);
    down = false;
    await h.fire();
    // Le passage de reprise publie les chapitres en retard.
    expect(h.run).toHaveBeenCalledTimes(2);
  });

  it('rearm apres une programmation remplace la minuterie existante', async () => {
    let next: Date | null = null;
    const h = harness(async () => next);
    await h.scheduler.start();
    expect(h.scheduler.pendingDelay()).toBe(6 * H);
    next = new Date(h.now() + 30 * 60 * 1000);
    await h.scheduler.rearm();
    expect(h.timers).toHaveLength(1);
    expect(h.scheduler.pendingDelay()).toBe(30 * 60 * 1000);
  });

  it('stop desarme et ignore les relectures en cours', async () => {
    let resolve: (d: Date | null) => void = () => {};
    const h = harness(() => new Promise((r) => { resolve = r; }));
    const pending = h.scheduler.rearm();
    h.scheduler.stop();
    resolve(new Date(h.now() + H));
    await pending;
    expect(h.timers).toHaveLength(0);
    expect(h.scheduler.pendingDelay()).toBeNull();
  });

  it('seule la derniere relecture arme la minuterie', async () => {
    const resolvers: ((d: Date | null) => void)[] = [];
    const h = harness(() => new Promise((r) => { resolvers.push(r); }));
    const first = h.scheduler.rearm();
    const second = h.scheduler.rearm();
    resolvers[1](new Date(h.now() + H));
    resolvers[0](new Date(h.now() + 5 * H));
    await Promise.all([first, second]);
    expect(h.timers).toHaveLength(1);
    expect(h.scheduler.pendingDelay()).toBe(H);
  });
});

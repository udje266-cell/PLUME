import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, UsageMeter, limitsFromEnv, parseUsageState } from './usageMeter';

const limits = { ...DEFAULT_LIMITS, ai: { perUser: 2, global: 5 } };

describe('UsageMeter', () => {
  it('refuses once the per-user daily cap is reached', () => {
    const m = new UsageMeter(limits, () => Date.UTC(2026, 0, 1, 10));
    expect(m.take('ai', 'u1').ok).toBe(true);
    expect(m.take('ai', 'u1').ok).toBe(true);
    expect(m.take('ai', 'u1')).toEqual({ ok: false, scope: 'user' });
    expect(m.take('ai', 'u2').ok).toBe(true);
  });

  it('refuses once the global cap is reached, even for exempt users', () => {
    const m = new UsageMeter(limits, () => Date.UTC(2026, 0, 1));
    for (const u of ['a', 'b']) { m.take('ai', u); m.take('ai', u); }
    expect(m.take('ai', 'admin', 1, true).ok).toBe(true);
    expect(m.take('ai', 'admin', 1, true)).toEqual({ ok: false, scope: 'global' });
  });

  it('emits a single alert when crossing 80% of the global cap', () => {
    const m = new UsageMeter(limits, () => Date.UTC(2026, 0, 1));
    const results = ['a', 'a', 'b', 'b', 'c'].map((u) => m.take('ai', u));
    expect(results.filter((r) => r.ok && r.alert === 'ai')).toHaveLength(1);
    expect(results[3]).toEqual({ ok: true, alert: 'ai' });
  });

  it('resets counters on a new UTC day', () => {
    let now = Date.UTC(2026, 0, 1, 23);
    const m = new UsageMeter(limits, () => now);
    m.take('ai', 'u'); m.take('ai', 'u');
    expect(m.take('ai', 'u').ok).toBe(false);
    now = Date.UTC(2026, 0, 2, 0, 1);
    expect(m.take('ai', 'u').ok).toBe(true);
  });

  it('refund gives units back', () => {
    const m = new UsageMeter(limits, () => Date.UTC(2026, 0, 1));
    m.take('ai', 'u'); m.take('ai', 'u');
    m.refund('ai', 'u');
    expect(m.take('ai', 'u').ok).toBe(true);
    expect(m.snapshot().kinds.find((k) => k.kind === 'ai')?.used).toBe(2);
  });

  it('restores persisted state for the same day only', () => {
    const now = () => Date.UTC(2026, 0, 1);
    const saved = parseUsageState({ day: '2026-01-01', global: { ai: 5 }, users: {}, alerted: ['ai'] });
    expect(new UsageMeter(limits, now, saved).take('ai', 'x').ok).toBe(false);
    const old = parseUsageState({ day: '2025-12-31', global: { ai: 5 }, users: {} });
    expect(new UsageMeter(limits, now, old).take('ai', 'x').ok).toBe(true);
  });

  it('reports dirty state once per change', () => {
    const m = new UsageMeter(limits, () => Date.UTC(2026, 0, 1));
    expect(m.takeDirtyState()).toBeNull();
    m.take('upload', 'u');
    expect(m.takeDirtyState()?.global.upload).toBe(1);
    expect(m.takeDirtyState()).toBeNull();
  });
});

describe('limitsFromEnv', () => {
  it('reads overrides and keeps defaults otherwise', () => {
    const l = limitsFromEnv({ USAGE_TTS_CHARS_GLOBAL: '1000', USAGE_AI_USER: 'abc' });
    expect(l.ttsChars.global).toBe(1000);
    expect(l.ai.perUser).toBe(DEFAULT_LIMITS.ai.perUser);
  });
});

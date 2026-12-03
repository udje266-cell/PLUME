import { describe, it, expect } from 'vitest';
import { shouldPreloadPiper, isSlowDevice, RECENT_USE_MS, RECENT_USE_SLOW_MS } from './preloadPolicy';

const now = 1_000_000_000_000;

describe('shouldPreloadPiper', () => {
  it('never preloads when audio was never used', () => {
    expect(shouldPreloadPiper({ lastUsedAt: null, now, cores: 8, audioEnabled: true })).toBe(false);
  });

  it('never preloads when audio is disabled', () => {
    expect(shouldPreloadPiper({ lastUsedAt: now - 1000, now, cores: 8, audioEnabled: false })).toBe(false);
  });

  it('preloads on a fast device used within 7 days', () => {
    expect(shouldPreloadPiper({ lastUsedAt: now - RECENT_USE_MS + 1, now, cores: 8, memoryGb: 8, audioEnabled: true })).toBe(true);
  });

  it('skips a slow device not used in the last 24 h', () => {
    expect(shouldPreloadPiper({ lastUsedAt: now - RECENT_USE_SLOW_MS - 1, now, cores: 4, audioEnabled: true })).toBe(false);
  });

  it('preloads a slow device used in the last 24 h', () => {
    expect(shouldPreloadPiper({ lastUsedAt: now - 60_000, now, cores: 4, memoryGb: 2, audioEnabled: true })).toBe(true);
  });

  it('detects slow devices by cores or memory', () => {
    expect(isSlowDevice(4, 8)).toBe(true);
    expect(isSlowDevice(8, 2)).toBe(true);
    expect(isSlowDevice(8, 8)).toBe(false);
    expect(isSlowDevice(undefined, undefined)).toBe(false);
  });
});

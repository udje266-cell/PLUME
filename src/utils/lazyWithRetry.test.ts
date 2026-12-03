import { describe, it, expect, vi } from 'vitest';
import { importWithRetry } from './lazyWithRetry';

const noSleep = () => Promise.resolve();

describe('importWithRetry', () => {
  it('returns the module on first success', async () => {
    const importer = vi.fn().mockResolvedValue({ default: 1 });
    await expect(importWithRetry(importer, 3, noSleep)).resolves.toEqual({ default: 1 });
    expect(importer).toHaveBeenCalledTimes(1);
  });

  it('retries after a failed chunk load', async () => {
    const importer = vi.fn()
      .mockRejectedValueOnce(new Error('chunk'))
      .mockResolvedValue({ default: 2 });
    await expect(importWithRetry(importer, 3, noSleep)).resolves.toEqual({ default: 2 });
    expect(importer).toHaveBeenCalledTimes(2);
  });

  it('throws the last error after every attempt failed', async () => {
    const importer = vi.fn().mockRejectedValue(new Error('down'));
    await expect(importWithRetry(importer, 3, noSleep)).rejects.toThrow('down');
    expect(importer).toHaveBeenCalledTimes(3);
  });
});

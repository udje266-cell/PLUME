import { describe, it, expect, vi } from 'vitest';
import { asyncHandler, wrapAsyncRoutes } from './asyncHandler';

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('asyncHandler', () => {
  it('transmet une promesse rejetee a next', async () => {
    const err = new Error('boom');
    const next = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    asyncHandler(async () => { throw err; })({ method: 'GET', path: '/x' } as any, { headersSent: false } as any, next);
    await flush();
    expect(next).toHaveBeenCalledWith(err);
  });

  it('ne rappelle pas next si la reponse est deja partie', async () => {
    const next = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    asyncHandler(async () => { throw new Error('x'); })({ method: 'GET', path: '/x' } as any, { headersSent: true } as any, next);
    await flush();
    expect(next).not.toHaveBeenCalled();
  });

  it('transmet une erreur synchrone a next', () => {
    const next = vi.fn();
    asyncHandler(() => { throw new Error('sync'); })({} as any, {} as any, next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});

describe('wrapAsyncRoutes', () => {
  it('enveloppe les handlers mais laisse app.get(nom) intact', () => {
    const get = vi.fn((..._a: unknown[]) => 'setting');
    const app: any = { get, post: vi.fn(), put: vi.fn(), delete: vi.fn(), patch: vi.fn() };
    wrapAsyncRoutes(app);
    expect(app.get('env')).toBe('setting');
    const handler = async () => {};
    app.get('/a', handler);
    const passed = get.mock.calls[1];
    expect(passed[0]).toBe('/a');
    expect(passed[1]).not.toBe(handler);
    expect(typeof passed[1]).toBe('function');
  });
});

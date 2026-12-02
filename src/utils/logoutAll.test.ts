import { describe, it, expect, vi, beforeEach } from 'vitest';
vi.mock('./auth', () => ({ setAuthToken: vi.fn() }));
import { setAuthToken } from './auth';
import { logoutAllDevices, LogoutAllError } from './logoutAll';

const reply = (status: number, body: unknown) => vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });

describe('logoutAllDevices', () => {
  beforeEach(() => vi.mocked(setAuthToken).mockClear());
  it('enregistre le nouveau token renvoyé (champ token)', async () => {
    const f = reply(200, { token: 'abc' });
    await logoutAllDevices(f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledWith('/api/auth/logout-all', expect.objectContaining({ method: 'POST' }));
    expect(setAuthToken).toHaveBeenCalledWith('abc');
  });
  it('accepte aussi accessToken', async () => {
    await logoutAllDevices(reply(200, { accessToken: 'xyz' }) as unknown as typeof fetch);
    expect(setAuthToken).toHaveBeenCalledWith('xyz');
  });
  it('lève une erreur si la requête échoue, sans toucher au token', async () => {
    await expect(logoutAllDevices(reply(500, { error: 'boom' }) as unknown as typeof fetch)).rejects.toBeInstanceOf(LogoutAllError);
    expect(setAuthToken).not.toHaveBeenCalled();
  });
});

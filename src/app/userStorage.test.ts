import { beforeEach, describe, expect, it } from 'vitest';
import { sameAccount, saveLocalUserEdit } from './userStorage';
import type { User } from '../types';

const u = (id: string) => ({ id, username: id }) as User;

describe('sameAccount', () => {
  it('ignores a late response for a previous account', () => {
    expect(sameAccount(u('new'), u('old'))?.id).toBe('new');
    expect(sameAccount(null, u('old'))).toBeNull();
    expect(sameAccount(u('me'), { ...u('me'), username: 'x' })?.username).toBe('x');
  });
});

describe('saveLocalUserEdit', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    globalThis.localStorage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => { data.set(k, v); },
      removeItem: (k: string) => { data.delete(k); },
      clear: () => data.clear(),
      key: () => null,
      length: 0,
    } as Storage;
  });
  it('never stores another user as the current user', () => {
    saveLocalUserEdit(u('me'));
    saveLocalUserEdit(u('author'), false);
    expect(JSON.parse(localStorage.getItem('plume_current_user') || '{}').id).toBe('me');
  });
});

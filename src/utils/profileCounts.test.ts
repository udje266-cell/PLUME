import { describe, expect, it } from 'vitest';
import { socialCount, withFollowerDelta } from './profileCounts';
import type { User } from '../types';

const base = { id: 'u', username: 'u', followers: [], following: [] } as unknown as User;

describe('socialCount', () => {
  it('uses the server counter for a third party whose list was trimmed', () => {
    const user = { ...base, followers: [], followersCount: 13 } as User;
    expect(socialCount(user, 'followers', false)).toBe(13);
  });
  it('returns null when the owner hid the counter', () => {
    expect(socialCount({ ...base, followersCount: null } as User, 'followers', false)).toBeNull();
    expect(socialCount({ ...base, friendsCount: null } as User, 'friends', false)).toBeNull();
  });
  it('falls back to the list length without server counter', () => {
    expect(socialCount({ ...base, following: ['a', 'b'] } as User, 'following', false)).toBe(2);
  });
  it('counts mutual follows as friends on my own profile', () => {
    const me = { ...base, followers: ['a', 'b'], following: ['b', 'c'] } as User;
    expect(socialCount(me, 'friends', true)).toBe(1);
  });
  it('never shows less than the optimistic list', () => {
    expect(socialCount({ ...base, followers: ['a', 'v'], followersCount: 1 } as User, 'followers', false)).toBe(2);
  });
});

describe('withFollowerDelta', () => {
  it('adjusts a numeric counter and ignores a hidden one', () => {
    expect(withFollowerDelta({ ...base, followersCount: 3 } as User, 1)).toEqual({ followersCount: 4 });
    expect(withFollowerDelta({ ...base, followersCount: 0 } as User, -1)).toEqual({ followersCount: 0 });
    expect(withFollowerDelta({ ...base, followersCount: null } as User, 1)).toEqual({});
  });
});

import { describe, expect, it } from 'vitest';
import { MAX_PROFILE_RETURN_DEPTH, popProfileReturn, pushProfileReturn, type ProfileReturnEntry } from './profileReturnStack';
import type { Story, User } from '../types';

const u = (id: string) => ({ id }) as User;
const entry = (over: Partial<ProfileReturnEntry>): ProfileReturnEntry => ({ user: null, story: null, tab: null, ...over });

describe('profile return stack', () => {
  it('returns to the previously viewed profile', () => {
    const stack = pushProfileReturn([], entry({ user: u('a') }), 'b');
    const { entry: back, rest } = popProfileReturn(stack);
    expect(back?.user?.id).toBe('a');
    expect(rest).toEqual([]);
  });
  it('remembers the story sheet the profile was opened from', () => {
    const story = { id: 's' } as Story;
    const stack = pushProfileReturn([], entry({ story }), 'a');
    expect(popProfileReturn(stack).entry?.story).toBe(story);
  });
  it('does not stack the same profile twice', () => {
    expect(pushProfileReturn([], entry({ user: u('a') }), 'a')).toEqual([]);
  });
  it('is bounded and empty-safe', () => {
    let stack: ProfileReturnEntry[] = [];
    for (let i = 0; i < MAX_PROFILE_RETURN_DEPTH + 5; i += 1) stack = pushProfileReturn(stack, entry({ user: u(`x${i}`) }), 'y');
    expect(stack).toHaveLength(MAX_PROFILE_RETURN_DEPTH);
    expect(popProfileReturn([]).entry).toBeNull();
  });
});

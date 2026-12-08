import { describe, it, expect } from 'vitest';
import {
  otpCodesEqual,
  isValidElevenVoiceId,
  resolveSelfRoleChange,
  applyPrivacyToPublicProfile,
  canListSocial,
  filterPresence,
  canRelayGroupSignal,
  ageInYears,
  resolveInitialRole,
  isSignupCompletionPath,
} from './securityRules';

describe('otpCodesEqual', () => {
  it('accepts the exact code', () => expect(otpCodesEqual('123456', '123456')).toBe(true));
  it('rejects a different code, length or type', () => {
    expect(otpCodesEqual('123456', '123457')).toBe(false);
    expect(otpCodesEqual('123456', '12345')).toBe(false);
    expect(otpCodesEqual('123456', 123456)).toBe(false);
  });
});

describe('isValidElevenVoiceId', () => {
  it('accepts alphanumeric ids', () => expect(isValidElevenVoiceId('21m00Tcm4TlvDq8ikWAM')).toBe(true));
  it('rejects path injection and short ids', () => {
    expect(isValidElevenVoiceId('../../v1/user')).toBe(false);
    expect(isValidElevenVoiceId('abc')).toBe(false);
    expect(isValidElevenVoiceId(undefined)).toBe(false);
  });
});

describe('resolveSelfRoleChange', () => {
  it('allows a first Lecteur -> Auteur change', () => {
    expect(resolveSelfRoleChange('Lecteur', 'Auteur', false)).toEqual({ allowed: true, changed: true });
  });
  it('refuses a second change', () => {
    expect(resolveSelfRoleChange('Auteur', 'Lecteur', true).allowed).toBe(false);
  });
  it('refuses any Administrateur transition', () => {
    expect(resolveSelfRoleChange('Lecteur', 'Administrateur', false).allowed).toBe(false);
    expect(resolveSelfRoleChange('Administrateur', 'Lecteur', false).allowed).toBe(false);
  });
  it('treats an unchanged role as a no-op even after a change', () => {
    expect(resolveSelfRoleChange('Auteur', 'Auteur', true)).toEqual({ allowed: true, changed: false });
  });
});

describe('applyPrivacyToPublicProfile', () => {
  const profile = { id: 'u', followers: ['a', 'v'], following: ['b', 'v'], stats: { x: 1 }, showcase: [] };
  it('exposes the real counters even when the lists are trimmed by showFriends=false', () => {
    const many = { id: 'u', followers: Array.from({ length: 13 }, (_, i) => `f${i}`), following: ['f1', 'z'] };
    const out = applyPrivacyToPublicProfile(many, { showFriends: false }, 'v') as Record<string, unknown>;
    expect(out.followers).toEqual([]);
    expect(out.followersCount).toBe(13);
    expect(out.followingCount).toBe(2);
    expect(out.friendsCount).toBe(1);
    expect(out.hiddenLists).toEqual({ followers: true, following: true, friends: true });
  });
  it('computes counters (friends = mutual follows) when everything is visible', () => {
    const out = applyPrivacyToPublicProfile(profile, {}, 'v') as Record<string, unknown>;
    expect(out).toMatchObject({ followersCount: 2, followingCount: 2, friendsCount: 1 });
  });
  it('always exposes counters when a list is hidden, but flags the list as private', () => {
    const out = applyPrivacyToPublicProfile(profile, { showFollowers: false }, 'v') as Record<string, unknown>;
    expect(out.followersCount).toBe(2);
    expect(out.followingCount).toBe(2);
    expect(out.followers).toEqual(['v']);
    expect(out.hiddenLists).toEqual({ followers: true, following: false, friends: false });
    const priv = applyPrivacyToPublicProfile(profile, { privateProfile: true }, 'v') as Record<string, unknown>;
    expect(priv).toMatchObject({ followersCount: null, followingCount: null, friendsCount: null });
  });
  it('keeps lists when visible', () => {
    const out = applyPrivacyToPublicProfile(profile, {}, 'v');
    expect(out.followers).toEqual(['a', 'v']);
    expect(out.stats).toEqual({ x: 1 });
  });
  it('hides lists but keeps the viewer relation', () => {
    const out = applyPrivacyToPublicProfile(profile, { showFollowers: false, showFollowing: false }, 'v');
    expect(out.followers).toEqual(['v']);
    expect(out.following).toEqual(['v']);
  });
  it('hides everything for a private profile and anonymous viewer', () => {
    const out = applyPrivacyToPublicProfile(profile, { privateProfile: true }, null) as Record<string, unknown>;
    expect(out.followers).toEqual([]);
    expect(out.following).toEqual([]);
    expect(out.stats).toBeUndefined();
    expect(out.showcase).toBeUndefined();
  });
  it('hides the showcase when the owner disabled it but keeps stats', () => {
    const withShowcase = { ...profile, showcase: [{ id: 'a1', title: 'T' }] };
    const out = applyPrivacyToPublicProfile(withShowcase, { showcaseEnabled: false }, 'v') as Record<string, unknown>;
    expect(out.showcase).toBeUndefined();
    expect(out.stats).toEqual({ x: 1 });
  });
  it('keeps the showcase when enabled or unset', () => {
    const withShowcase = { ...profile, showcase: [{ id: 'a1', title: 'T' }] };
    expect(applyPrivacyToPublicProfile(withShowcase, { showcaseEnabled: true }, 'v').showcase).toEqual([{ id: 'a1', title: 'T' }]);
    expect(applyPrivacyToPublicProfile(withShowcase, {}, 'v').showcase).toEqual([{ id: 'a1', title: 'T' }]);
  });
  it('hiding friends hides both lists', () => {
    const out = applyPrivacyToPublicProfile(profile, { showFriends: false }, null);
    expect(out.followers).toEqual([]);
    expect(out.following).toEqual([]);
  });
});

describe('presence and group relays', () => {
  it('filters presence to contacts only', () => {
    expect(filterPresence(['a', 'b', 'c'], new Set(['b']))).toEqual(['b']);
  });
  it('relays group signals only between two members', () => {
    expect(canRelayGroupSignal(['a', 'b'], 'a', 'b')).toBe(true);
    expect(canRelayGroupSignal(['a', 'b'], 'a', 'x')).toBe(false);
    expect(canRelayGroupSignal(['a', 'b'], 'x', 'a')).toBe(false);
    expect(canRelayGroupSignal(['a'], 'a', 'a')).toBe(false);
  });
});

describe('ageInYears', () => {
  it('computes completed years', () => {
    const now = new Date('2026-06-15T00:00:00Z');
    expect(ageInYears(new Date('2013-06-15T00:00:00Z'), now)).toBe(13);
    expect(ageInYears(new Date('2013-06-16T00:00:00Z'), now)).toBe(12);
  });
});

describe('resolveInitialRole', () => {
  it('allows Lecteur or Auteur while signup is not completed', () => {
    expect(resolveInitialRole(false, 'Auteur')).toEqual({ allowed: true, role: 'Auteur' });
    expect(resolveInitialRole(false, 'Lecteur')).toEqual({ allowed: true, role: 'Lecteur' });
  });
  it('refuses once signup is completed (normal one-change rule applies)', () => {
    const r = resolveInitialRole(true, 'Auteur');
    expect(r.allowed).toBe(false);
    expect(r.status).toBe(409);
  });
  it('never allows Administrateur or unknown roles', () => {
    expect(resolveInitialRole(false, 'Administrateur').allowed).toBe(false);
    expect(resolveInitialRole(false, 'x').allowed).toBe(false);
    expect(resolveInitialRole(false, undefined).allowed).toBe(false);
  });
});

describe('isSignupCompletionPath', () => {
  it('opens only completion, self profile, logout and technical routes', () => {
    expect(isSignupCompletionPath('POST', '/api/auth/complete-signup', 'u1')).toBe(true);
    expect(isSignupCompletionPath('PUT', '/api/users/u1', 'u1')).toBe(true);
    expect(isSignupCompletionPath('PUT', '/api/users/u2', 'u1')).toBe(false);
    expect(isSignupCompletionPath('POST', '/api/stories', 'u1')).toBe(false);
  });
});

describe('canListSocial', () => {
  it('follows the owner preferences', () => {
    expect(canListSocial('followers', {})).toBe(true);
    expect(canListSocial('followers', { showFollowers: false })).toBe(false);
    expect(canListSocial('following', { showFriends: false })).toBe(false);
    expect(canListSocial('following', { privateProfile: true })).toBe(false);
  });
});

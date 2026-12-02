import { describe, it, expect } from 'vitest';
import { partitionAddableMembers, isAddableMember, otherPartyIds } from './clubMembers';

const ctx = {
  selfId: 'me',
  friendIds: new Set(['f1', 'f2', 'f3', 'f4']),
  blockedIds: new Set(['f2']),
  bannedIds: new Set(['f3']),
};

describe('clubMembers', () => {
  it('only accepts friends that are neither blocked nor banned', () => {
    const r = partitionAddableMembers(['f1', 'f2', 'f3', 'stranger', 'me', 'f4', 'f1', 42], ctx);
    expect(r.allowed).toEqual(['f1', 'f4']);
    expect(r.rejected).toEqual(['f2', 'f3', 'stranger', 'me']);
  });

  it('rejects self even if listed as friend', () => {
    expect(isAddableMember('me', { ...ctx, friendIds: new Set(['me']) })).toBe(false);
  });

  it('extracts the other party of bidirectional rows', () => {
    const rows = [{ a: 'me', b: 'x' }, { a: 'y', b: 'me' }];
    expect(Array.from(otherPartyIds(rows, 'me', 'a', 'b'))).toEqual(['x', 'y']);
  });
});

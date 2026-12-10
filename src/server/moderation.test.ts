import { describe, it, expect } from 'vitest';
import { blocks, isActive, matchBlocked, sanctionExpiry } from './moderation';

describe('moderation', () => {
  it('une restriction ciblee ne bloque que son action, une suspension bloque tout', () => {
    expect(blocks(['RESTRICT_DM'], 'dm')).toBe(true);
    expect(blocks(['RESTRICT_DM'], 'comment')).toBe(false);
    expect(blocks(['SUSPENSION'], 'publish')).toBe(true);
    expect(blocks(['WARNING'], 'dm')).toBe(false);
  });

  it('une sanction expiree ou levee n est plus active', () => {
    const now = Date.UTC(2026, 11, 10);
    expect(isActive({ liftedAt: null, expiresAt: null }, now)).toBe(true);
    expect(isActive({ liftedAt: null, expiresAt: new Date(now - 1) }, now)).toBe(false);
    expect(isActive({ liftedAt: new Date(now), expiresAt: null }, now)).toBe(false);
  });

  it('calcule la fin d une sanction et borne la duree', () => {
    const now = Date.UTC(2026, 0, 1);
    expect(sanctionExpiry(7, now)?.getTime()).toBe(now + 7 * 86_400_000);
    expect(sanctionExpiry(0, now)).toBeNull();
    expect(sanctionExpiry('abc', now)).toBeNull();
  });

  it('le filtre respecte les frontieres de mot et detecte les liens', () => {
    expect(matchBlocked('Quel idiot !', ['idiot'])).toBe('idiot');
    expect(matchBlocked('idiotie', ['idiot'])).toBeNull();
    expect(matchBlocked('va sur spam.example/x', ['spam.example'])).toBe('spam.example');
    expect(matchBlocked('rien de mal', [])).toBeNull();
  });
});

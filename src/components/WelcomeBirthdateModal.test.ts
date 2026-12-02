import { describe, it, expect } from 'vitest';
import { birthDateErrorKey } from './WelcomeBirthdateModal';

describe('birthDateErrorKey', () => {
  it('requires a date', () => expect(birthDateErrorKey('')).toBe('welcome.errors.missing'));
  it('rejects future dates', () => expect(birthDateErrorKey('2999-01-01')).toBe('welcome.errors.invalid'));
  it('rejects users under 13', () => {
    const d = new Date(); d.setFullYear(d.getFullYear() - 10);
    expect(birthDateErrorKey(d.toISOString().slice(0, 10))).toBe('welcome.errors.tooYoung');
  });
  it('accepts an adult date', () => expect(birthDateErrorKey('1990-05-04')).toBeNull());
});

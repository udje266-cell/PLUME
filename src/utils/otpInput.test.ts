import { describe, it, expect } from 'vitest';
import { extractOtpDigits } from './otpInput';

describe('extractOtpDigits', () => {
  it('garde un code tape ou colle seul', () => {
    expect(extractOtpDigits('123456')).toBe('123456');
    expect(extractOtpDigits(' 123456\n')).toBe('123456');
    expect(extractOtpDigits('7')).toBe('7');
  });
  it('retrouve le code dans le mail copie en entier', () => {
    const mail = 'Pour finaliser votre inscription, utilisez le code de validation a 6 chiffres ci-dessous :\n 123456 \nCe code est valide pendant 10 minutes.';
    expect(extractOtpDigits(mail)).toBe('123456');
  });
  it('accepte un code separe par des espaces', () => {
    expect(extractOtpDigits('Code : 123 456')).toBe('123456');
    expect(extractOtpDigits('1 2 3 4 5 6')).toBe('123456');
  });
});

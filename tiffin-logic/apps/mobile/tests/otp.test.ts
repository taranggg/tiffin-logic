import { describe, expect, it } from 'vitest';
import { friendly } from '../src/logic/errors';
import { validateOtp } from '../src/logic/validation';

describe('email code validation', () => {
  it('asks for the code, and wants only digits of the right length', () => {
    expect(validateOtp('')).toMatch(/Enter the code/);
    expect(validateOtp('1234')).toMatch(/8 digits/);
    expect(validateOtp('12a45678')).toMatch(/8 digits/);
    expect(validateOtp('1234 5678')).toBeUndefined();
    expect(validateOtp('123456')).toMatch(/8 digits/);
  });
});

describe('email code errors', () => {
  it('explains a wrong or expired code without mentioning passwords', () => {
    const f = friendly({ status: 401, message: 'That code is wrong or has expired.' }, 'otp');
    expect(f.title).toBe('That code did not work');
    expect(f.message).not.toMatch(/password/i);
  });

  it('asks people to wait when codes are rate limited', () => {
    const f = friendly({ status: 429 }, 'otp');
    expect(f.title).toBe('Please wait a moment');
    expect(f.message).toMatch(/new one/);
  });
});

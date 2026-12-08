import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it, vi } from 'vitest';
import { SupabaseRestClient } from '../src/common/supabase/index.js';
import { SendOtpDto, SupabaseAuthService, VerifyOtpDto } from '../src/modules/auth/index.js';

/** A fetch that answers every call with one status and body, and records what was sent. */
function fakeFetch(status: number, body: unknown) {
  return vi.fn(
    async (_url: string, _init?: RequestInit) =>
      ({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) }) as unknown as Response,
  );
}

function service(impl: ReturnType<typeof fakeFetch>) {
  const client = new SupabaseRestClient({ url: 'https://x.supabase.co', key: 'k' }, impl as unknown as typeof fetch);
  return new SupabaseAuthService(client, { allowUnverifiedSignup: true });
}

describe('email OTP input', () => {
  it('normalises the email and accepts a spaced code', () => {
    const dto = plainToInstance(VerifyOtpDto, { email: '  Priya@Gmail.com ', token: '123 456' });
    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.email).toBe('priya@gmail.com');
    expect(dto.token).toBe('123456');
  });

  it('rejects a bad email or a short code', () => {
    expect(validateSync(plainToInstance(SendOtpDto, { email: 'priya@' })).length).toBeGreaterThan(0);
    expect(validateSync(plainToInstance(VerifyOtpDto, { email: 'a@b.co', token: '1234' })).length).toBeGreaterThan(0);
  });
});

describe('email OTP', () => {
  it('asks Supabase to email a code and create the user if new', async () => {
    const impl = fakeFetch(200, {});
    await expect(service(impl).sendEmailOtp('priya@gmail.com')).resolves.toEqual({ sent: true });
    const [url, init] = impl.mock.calls[0]!;
    expect(url).toContain('/auth/v1/otp');
    expect(JSON.parse(String(init?.body))).toEqual({ email: 'priya@gmail.com', create_user: true });
  });

  it('turns Supabase rate limits into a 429', async () => {
    const impl = fakeFetch(429, { msg: 'For security purposes, you can only request this after 45 seconds.' });
    await expect(service(impl).sendEmailOtp('priya@gmail.com')).rejects.toMatchObject({ status: 429 });
  });

  it('says codes are unavailable when the mailer fails', async () => {
    const impl = fakeFetch(400, { msg: 'Error sending magic link email' });
    await expect(service(impl).sendEmailOtp('priya@gmail.com')).rejects.toMatchObject({ status: 503 });
  });

  it('explains when the built-in mailer refuses an address outside the team', async () => {
    const impl = fakeFetch(400, { error_code: 'email_address_not_authorized', msg: 'Email address "a@b.co" cannot be used as it is not authorized' });
    await expect(service(impl).sendEmailOtp('a@b.co')).rejects.toMatchObject({ status: 503 });
  });

  it('verifies the code as an email OTP and returns a session', async () => {
    const impl = fakeFetch(200, { access_token: 'a', refresh_token: 'r', expires_in: 3600, user: { id: 'u1', email: 'priya@gmail.com' } });
    const session = await service(impl).verifyEmailOtp('priya@gmail.com', '123456');
    expect(session).toMatchObject({ access_token: 'a', user: { id: 'u1', email: 'priya@gmail.com' } });
    const [url, init] = impl.mock.calls[0]!;
    expect(url).toContain('/auth/v1/verify');
    expect(JSON.parse(String(init?.body))).toEqual({ email: 'priya@gmail.com', token: '123456', type: 'email' });
  });

  it('gives one message for a wrong or expired code', async () => {
    const impl = fakeFetch(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
    await expect(service(impl).verifyEmailOtp('priya@gmail.com', '000000')).rejects.toMatchObject({
      status: 401,
      message: 'That code is wrong or has expired.',
    });
  });
});

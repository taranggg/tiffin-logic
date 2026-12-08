import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { SupabaseRequestError, type SupabaseRestClient } from '../../common/supabase/index.js';
import type { AuthSession, AuthUser, VerificationRequired } from './auth.types.js';

export interface SupabaseAuthOptions {
  /**
   * true: create users pre-confirmed through the Admin API (no email needed).
   * false: sign up through the public endpoint, which emails a confirmation
   * code; the account works once that code is verified (POST /auth/otp/verify).
   * Needs custom SMTP and "Confirm email" turned on in Supabase.
   */
  allowUnverifiedSignup: boolean;
}

interface SupabaseTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: { id: string; email: string | null; created_at?: string };
}

const VERIFY_CACHE_MS = 60_000;
const VERIFY_CACHE_MAX = 1_000;

function toSession(session: SupabaseTokenResponse): AuthSession {
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: session.expires_in,
    token_type: 'bearer',
    user: { id: session.user.id, email: session.user.email, created_at: session.user.created_at },
  };
}

/** True when Supabase itself was unreachable or failed — not the user's fault. */
function isUpstreamFailure(error: unknown): boolean {
  return error instanceof SupabaseRequestError && (error.status === 0 || error.status >= 500);
}

@Injectable()
export class SupabaseAuthService {
  private readonly logger = new Logger(SupabaseAuthService.name);
  /** access_token → { user, expiresAt } — avoids a round trip on every request. */
  private readonly verifyCache = new Map<string, { user: AuthUser; expiresAt: number }>();

  constructor(
    private readonly client: SupabaseRestClient,
    private readonly options: SupabaseAuthOptions,
  ) {}

  /** POST /auth/signup */
  async signUp(email: string, password: string): Promise<AuthSession | VerificationRequired> {
    if (!this.options.allowUnverifiedSignup) return this.signUpWithVerification(email, password);

    try {
      await this.client.call('/auth/v1/admin/users', {
        method: 'POST',
        body: JSON.stringify({ email, password, email_confirm: true }),
      });
    } catch (err) {
      const status = err instanceof SupabaseRequestError ? err.status : 0;
      const text = err instanceof SupabaseRequestError ? err.responseBody.toLowerCase() : '';
      if (status === 422 || text.includes('already')) {
        throw new ConflictException('That email is already registered. Try signing in instead.');
      }
      if (isUpstreamFailure(err)) throw new ServiceUnavailableException('Accounts are unavailable right now. Please try again shortly.');
      this.logger.error(`signup failed: ${(err as Error).message}`);
      throw new BadRequestException('Could not create that account.');
    }

    // Created users still have to authenticate — this yields a real session.
    return this.signIn(email, password);
  }

  /** Public sign-up: Supabase emails a code (the "Confirm signup" template). */
  private async signUpWithVerification(email: string, password: string): Promise<AuthSession | VerificationRequired> {
    let data: Partial<SupabaseTokenResponse> & { identities?: unknown[] };
    try {
      ({ data } = await this.client.call<typeof data>('/auth/v1/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }));
    } catch (err) {
      if (isUpstreamFailure(err)) throw new ServiceUnavailableException('Accounts are unavailable right now. Please try again shortly.');
      const status = err instanceof SupabaseRequestError ? err.status : 0;
      const text = err instanceof SupabaseRequestError ? err.responseBody.toLowerCase() : '';
      if (text.includes('already')) throw new ConflictException('That email is already registered. Try signing in instead.');
      if (status === 429 || text.includes('rate limit') || text.includes('security purposes')) {
        throw new HttpException('Please wait a minute before trying again.', HttpStatus.TOO_MANY_REQUESTS);
      }
      if (text.includes('password')) throw new BadRequestException('Choose a stronger password.');
      this.logger.error(`signup failed: ${(err as Error).message}`);
      throw new BadRequestException('Could not create that account.');
    }

    // "Confirm email" is off in Supabase: the account is live already.
    if (data.access_token && data.refresh_token && data.user) return toSession(data as SupabaseTokenResponse);

    // Supabase hides existing accounts by answering with a user that has no
    // identities (and sends nothing). Say so, or people wait for a code forever.
    if (Array.isArray(data.identities) && data.identities.length === 0) {
      throw new ConflictException('That email is already registered. Try signing in instead.');
    }
    return { verification_required: true, email };
  }

  /** Re-sends the confirmation code of a password sign-up that was never confirmed. */
  async resendSignupCode(email: string): Promise<{ sent: true }> {
    try {
      await this.client.call('/auth/v1/resend', { method: 'POST', body: JSON.stringify({ type: 'signup', email }) });
      return { sent: true };
    } catch (err) {
      if (isUpstreamFailure(err)) throw new ServiceUnavailableException('Sign-in codes are unavailable right now. Please try again shortly.');
      const status = err instanceof SupabaseRequestError ? err.status : 0;
      const text = err instanceof SupabaseRequestError ? err.responseBody.toLowerCase() : '';
      if (status === 429 || text.includes('rate limit') || text.includes('security purposes')) {
        throw new HttpException('Please wait a minute before asking for another code.', HttpStatus.TOO_MANY_REQUESTS);
      }
      this.logger.error(`signup resend failed: ${(err as Error).message}`);
      throw new BadRequestException('Could not send a code to that email.');
    }
  }

  /** POST /auth/signin */
  async signIn(email: string, password: string): Promise<AuthSession> {
    try {
      const { data } = await this.client.call<SupabaseTokenResponse>('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      return toSession(data);
    } catch (err) {
      if (isUpstreamFailure(err)) throw new ServiceUnavailableException('Sign-in is unavailable right now. Please try again shortly.');
      const status = err instanceof SupabaseRequestError ? err.status : 0;
      const text = err instanceof SupabaseRequestError ? err.responseBody.toLowerCase() : '';
      // Right password, unconfirmed email. Only reachable with the right password, so it leaks nothing.
      if (text.includes('not confirmed')) {
        throw new ForbiddenException({ error: 'EmailNotConfirmed', message: 'Confirm your email first. We can send you a new code.' });
      }
      if (status !== 400 && status !== 401) this.logger.error(`signin failed: ${(err as Error).message}`);
      // One message for every credential failure: never reveal whether the email exists.
      throw new UnauthorizedException('Wrong email or password.');
    }
  }

  /**
   * POST /auth/otp/send — Supabase generates, stores and expires the code and
   * emails it through the project's SMTP (Resend). The email template must
   * contain {{ .Token }} or people get a link instead of a code. New emails get
   * an account on first verify.
   */
  async sendEmailOtp(email: string): Promise<{ sent: true }> {
    try {
      await this.client.call('/auth/v1/otp', {
        method: 'POST',
        body: JSON.stringify({ email, create_user: true }),
      });
      return { sent: true };
    } catch (err) {
      if (isUpstreamFailure(err)) throw new ServiceUnavailableException('Sign-in codes are unavailable right now. Please try again shortly.');
      const status = err instanceof SupabaseRequestError ? err.status : 0;
      const text = err instanceof SupabaseRequestError ? err.responseBody.toLowerCase() : '';
      if (status === 429 || text.includes('rate limit') || text.includes('security purposes')) {
        throw new HttpException('Please wait a minute before asking for another code.', HttpStatus.TOO_MANY_REQUESTS);
      }
      // Supabase's built-in mailer only delivers to the project's team members.
      if (text.includes('not authorized')) {
        throw new ServiceUnavailableException('Email codes are not open to everyone yet. Please sign in with your password.');
      }
      if (text.includes('sending') || text.includes('smtp') || text.includes('signups not allowed')) {
        this.logger.error(`email otp not configured: ${(err as Error).message}`);
        throw new ServiceUnavailableException('We could not email a code right now. Please sign in with your password.');
      }
      this.logger.error(`otp send failed: ${(err as Error).message}`);
      throw new BadRequestException('Could not send a code to that email.');
    }
  }

  /** POST /auth/otp/verify — trades an emailed code for a session. */
  async verifyEmailOtp(email: string, token: string): Promise<AuthSession> {
    try {
      const { data } = await this.client.call<SupabaseTokenResponse>('/auth/v1/verify', {
        method: 'POST',
        body: JSON.stringify({ email, token, type: 'email' }),
      });
      return toSession(data);
    } catch (err) {
      if (isUpstreamFailure(err)) throw new ServiceUnavailableException('Sign-in is unavailable right now. Please try again shortly.');
      const status = err instanceof SupabaseRequestError ? err.status : 0;
      if (status !== 400 && status !== 401 && status !== 403) this.logger.error(`otp verify failed: ${(err as Error).message}`);
      throw new UnauthorizedException('That code is wrong or has expired.');
    }
  }

  /** POST /auth/refresh */
  async refresh(refreshToken: string): Promise<AuthSession> {
    try {
      const { data } = await this.client.call<SupabaseTokenResponse>('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      return toSession(data);
    } catch (err) {
      if (isUpstreamFailure(err)) throw new ServiceUnavailableException('Sign-in is unavailable right now. Please try again shortly.');
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }
  }

  /**
   * Validates a user access token. We ask Supabase (the token issuer) rather than
   * verifying a signature locally, so we never hold the project's JWT secret in
   * this service. Results are cached briefly to keep request latency flat.
   */
  async verifyToken(accessToken: string): Promise<AuthUser> {
    const now = Date.now();
    const cached = this.verifyCache.get(accessToken);
    if (cached && cached.expiresAt > now) return cached.user;
    if (cached) this.verifyCache.delete(accessToken);

    let body: { id: string; email: string | null; created_at?: string };
    try {
      ({ data: body } = await this.client.call<typeof body>('/auth/v1/user', {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      }));
    } catch (err) {
      // An outage must not look like "your session expired" — that would sign
      // everybody out of the app at once.
      if (isUpstreamFailure(err)) throw new ServiceUnavailableException('Sign-in is unavailable right now. Please try again shortly.');
      throw new UnauthorizedException('Your session is no longer valid. Please sign in again.');
    }

    const user: AuthUser = { id: body.id, email: body.email, created_at: body.created_at };
    this.remember(accessToken, user, now);
    return user;
  }

  private remember(token: string, user: AuthUser, now: number): void {
    if (this.verifyCache.size >= VERIFY_CACHE_MAX) {
      for (const [key, entry] of this.verifyCache) {
        if (entry.expiresAt <= now) this.verifyCache.delete(key);
      }
      // Still full: drop the oldest insertion (Map keeps insertion order).
      if (this.verifyCache.size >= VERIFY_CACHE_MAX) {
        const oldest = this.verifyCache.keys().next().value;
        if (oldest !== undefined) this.verifyCache.delete(oldest);
      }
    }
    this.verifyCache.set(token, { user, expiresAt: now + VERIFY_CACHE_MS });
  }
}

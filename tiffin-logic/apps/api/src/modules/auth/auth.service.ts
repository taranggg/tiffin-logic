import { BadRequestException, ConflictException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';

export interface AuthUser {
  id: string;
  email: string | null;
  created_at?: string;
}

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: 'bearer';
  user: AuthUser;
}

interface SupabaseAuthConfig {
  url: string;
  serviceRoleKey: string;
  /**
   * MVP: create users pre-confirmed through the Admin API.
   *
   * Why: Supabase's built-in mailer only delivers to project team members and is
   * limited to a couple of emails an hour, so a signup flow that depends on a
   * confirmation email cannot work until real SMTP is configured (Resend/SES).
   * The moment SMTP exists, set AUTH_ALLOW_UNVERIFIED_SIGNUP=false and switch
   * signUp() to the public /auth/v1/signup endpoint — one flag, one method.
   */
  allowUnverifiedSignup: boolean;
}

const VERIFY_CACHE_MS = 60_000;

@Injectable()
export class SupabaseAuthService {
  private readonly logger = new Logger(SupabaseAuthService.name);
  /** access_token → { user, expiresAt } — avoids a round trip on every request. */
  private readonly verifyCache = new Map<string, { user: AuthUser; expiresAt: number }>();

  constructor(private readonly config: SupabaseAuthConfig) {}

  private headers(extra: Record<string, string> = {}) {
    return {
      apikey: this.config.serviceRoleKey,
      Authorization: `Bearer ${this.config.serviceRoleKey}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${this.config.url.replace(/\/$/, '')}${path}`, {
      ...init,
      headers: this.headers((init.headers as Record<string, string>) ?? {}),
    });
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    if (!res.ok) {
      throw { status: res.status, body };
    }
    return body as T;
  }

  /** POST /auth/signup */
  async signUp(email: string, password: string): Promise<AuthSession> {
    if (!this.config.allowUnverifiedSignup) {
      throw new BadRequestException(
        'Email verification is required but no SMTP is configured. Set AUTH_ALLOW_UNVERIFIED_SIGNUP=true for the MVP.',
      );
    }

    try {
      await this.call('/auth/v1/admin/users', {
        method: 'POST',
        body: JSON.stringify({ email, password, email_confirm: true }),
      });
    } catch (err) {
      const status = (err as { status?: number }).status;
      const message = (err as { body?: { msg?: string; message?: string } }).body;
      const text = `${message?.msg ?? ''} ${message?.message ?? ''}`.toLowerCase();
      if (status === 422 || text.includes('already')) {
        throw new ConflictException('That email is already registered. Try signing in instead.');
      }
      this.logger.error(`signup failed: ${status} ${JSON.stringify(message)}`);
      throw new BadRequestException('Could not create that account.');
    }

    // Created users still have to authenticate — this yields a real session.
    return this.signIn(email, password);
  }

  /** POST /auth/signin */
  async signIn(email: string, password: string): Promise<AuthSession> {
    try {
      const session = await this.call<{
        access_token: string;
        refresh_token: string;
        expires_in: number;
        token_type: 'bearer';
        user: { id: string; email: string | null; created_at?: string };
      }>('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      return {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: session.expires_in,
        token_type: 'bearer',
        user: { id: session.user.id, email: session.user.email, created_at: session.user.created_at },
      };
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 400 || status === 401) {
        throw new UnauthorizedException('Wrong email or password.');
      }
      this.logger.error(`signin failed: ${status}`);
      throw new UnauthorizedException('Could not sign in.');
    }
  }

  /** POST /auth/refresh */
  async refresh(refreshToken: string): Promise<AuthSession> {
    try {
      const session = await this.call<{
        access_token: string;
        refresh_token: string;
        expires_in: number;
        user: { id: string; email: string | null; created_at?: string };
      }>('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      return {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: session.expires_in,
        token_type: 'bearer',
        user: { id: session.user.id, email: session.user.email, created_at: session.user.created_at },
      };
    } catch {
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }
  }

  /**
   * Validates a user access token. We ask Supabase (the token issuer) rather than
   * verifying a signature locally, so we never hold the project's JWT secret in
   * this service. Results are cached briefly to keep request latency flat.
   */
  async verifyToken(accessToken: string): Promise<AuthUser> {
    const cached = this.verifyCache.get(accessToken);
    if (cached && cached.expiresAt > Date.now()) return cached.user;

    let body: { id: string; email: string | null; created_at?: string };
    try {
      body = await this.call<{ id: string; email: string | null; created_at?: string }>('/auth/v1/user', {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    } catch {
      throw new UnauthorizedException('Your session is no longer valid. Please sign in again.');
    }

    const user: AuthUser = { id: body.id, email: body.email, created_at: body.created_at };
    this.verifyCache.set(accessToken, { user, expiresAt: Date.now() + VERIFY_CACHE_MS });
    if (this.verifyCache.size > 500) {
      // crude bound; tokens expire anyway
      const [oldest] = this.verifyCache.keys();
      this.verifyCache.delete(oldest);
    }
    return user;
  }
}

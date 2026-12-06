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

/** Shape we attach to the request once a token is verified. */
export interface AuthedRequest {
  user?: AuthUser;
  headers: Record<string, string | string[] | undefined>;
}

/** DI token for the auth service; `null` when Supabase is not configured (guest-only server). */
export const AUTH_SERVICE = Symbol('AUTH_SERVICE');

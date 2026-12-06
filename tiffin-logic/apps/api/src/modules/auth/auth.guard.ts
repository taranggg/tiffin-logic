import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthUser } from './supabase-auth.service.js';
import { SupabaseAuthService } from './supabase-auth.service.js';

export const AUTH_SERVICE = Symbol('AUTH_SERVICE');

/** Shape we attach to the request once a token is verified. */
export interface AuthedRequest {
  user?: AuthUser;
  headers: Record<string, string | undefined>;
}

function bearerToken(req: AuthedRequest): string | null {
  const header = req.headers['authorization'] ?? req.headers['Authorization'];
  if (!header || !header.toLowerCase().startsWith('bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

/**
 * Attaches the user when a valid token is present, and lets anonymous requests
 * through untouched. Used on routes that work for guests (building a plan) but
 * behave better when we know who is asking (the plan gets saved to them).
 */
@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(@Inject(AUTH_SERVICE) private readonly auth: SupabaseAuthService | null) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token = bearerToken(req);
    if (!token) return true;
    if (!this.auth) throw new UnauthorizedException('Sign-in is not configured on this server.');
    req.user = await this.auth.verifyToken(token);
    return true;
  }
}

/** Rejects anonymous requests. */
@Injectable()
export class RequireAuthGuard implements CanActivate {
  constructor(@Inject(AUTH_SERVICE) private readonly auth: SupabaseAuthService | null) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token = bearerToken(req);
    if (!token) throw new UnauthorizedException('Please sign in.');
    if (!this.auth) throw new ServiceUnavailableException('Sign-in is not configured on this server.');
    req.user = await this.auth.verifyToken(token);
    return true;
  }
}

/** `@CurrentUser() user?: AuthUser` — undefined for guests. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser | undefined =>
    context.switchToHttp().getRequest<AuthedRequest>().user,
);

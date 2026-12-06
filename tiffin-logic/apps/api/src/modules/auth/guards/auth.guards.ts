import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { AUTH_SERVICE, type AuthedRequest } from '../auth.types.js';
import { SupabaseAuthService } from '../supabase-auth.service.js';

export function bearerToken(req: AuthedRequest): string | null {
  const raw = req.headers['authorization'] ?? req.headers['Authorization'];
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (!header || !header.toLowerCase().startsWith('bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

/**
 * Attaches the user when a valid token is present, and lets anonymous requests
 * through untouched. Used on routes that work for guests (building a plan) but
 * behave better when we know who is asking (the plan gets saved to them).
 * A token that is present but invalid is still a 401: silently treating it as
 * a guest would save the user's plan where they can never find it.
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

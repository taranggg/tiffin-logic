/**
 * One PostgREST client for every Supabase-backed repository.
 *
 * - Service-role key on every call (it never leaves the server).
 * - A hard timeout, so a slow database turns into a clean error instead of a
 *   request that hangs until the client gives up.
 * - Errors carry status and path for the logs; the global exception filter
 *   makes sure none of that detail reaches an API client.
 */
export interface SupabaseConfig {
  url: string;
  /** Service-role key — server-side only, never sent to the app. */
  key: string;
  /** Per-request timeout. Default 10 s. */
  timeoutMs?: number;
}

export type FetchLike = typeof fetch;

export class SupabaseRequestError extends Error {
  constructor(
    readonly method: string,
    readonly path: string,
    readonly status: number,
    readonly responseBody: string,
  ) {
    super(`Supabase ${method} ${path} failed (${status}): ${responseBody.slice(0, 300)}`);
    this.name = 'SupabaseRequestError';
  }
}

const DEFAULT_TIMEOUT_MS = 10_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A stale link or a typo must be a 404, not a Postgres 22P02 → 500. */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export class SupabaseRestClient {
  private readonly baseUrl: string;

  constructor(
    private readonly config: SupabaseConfig,
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.baseUrl = config.url.replace(/\/+$/, '');
  }

  /** Absolute URL for a project path, e.g. `/auth/v1/user`. */
  url(path: string): string {
    return `${this.baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    // New-style secret keys (`sb_secret_…`) are not JWTs and only work in the
    // `apikey` header; legacy `service_role` JWTs are also sent as a bearer.
    const isJwt = this.config.key.startsWith('eyJ');
    return {
      apikey: this.config.key,
      ...(isJwt ? { Authorization: `Bearer ${this.config.key}` } : {}),
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  /**
   * Raw call against any Supabase path (REST or Auth). Returns the parsed body
   * and response headers; throws SupabaseRequestError on a non-2xx answer.
   */
  async call<T>(path: string, init: RequestInit = {}): Promise<{ data: T; headers: Headers | undefined; status: number }> {
    const method = init.method ?? 'GET';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    let res: Response;
    try {
      res = await this.fetchImpl(this.url(path), {
        ...init,
        signal: controller.signal,
        headers: this.headers((init.headers as Record<string, string>) ?? {}),
      });
    } catch (error) {
      const reason = controller.signal.aborted ? 'timed out' : (error as Error).message;
      throw new SupabaseRequestError(method, path, 0, reason);
    } finally {
      clearTimeout(timer);
    }

    const text = res.status === 204 ? '' : await res.text().catch(() => '');
    if (!res.ok) throw new SupabaseRequestError(method, path, res.status, text);

    let data: T;
    try {
      data = (text ? JSON.parse(text) : undefined) as T;
    } catch {
      throw new SupabaseRequestError(method, path, res.status, 'response was not JSON');
    }
    return { data, headers: res.headers, status: res.status };
  }

  /** PostgREST call under `/rest/v1/`. Returns the parsed body. */
  async rest<T>(path: string, init: RequestInit = {}): Promise<T> {
    const { data } = await this.call<T>(`/rest/v1/${path}`, init);
    return data;
  }

  /** PostgREST call that also returns headers (e.g. `content-range` for counts). */
  restWithHeaders<T>(path: string, init: RequestInit = {}) {
    return this.call<T>(`/rest/v1/${path}`, init);
  }

  /** DELETE that reports how many rows matched. */
  async deleteReturningCount(path: string): Promise<number> {
    const rows = await this.rest<unknown[] | undefined>(path, {
      method: 'DELETE',
      headers: { Prefer: 'return=representation' },
    });
    return Array.isArray(rows) ? rows.length : 0;
  }
}

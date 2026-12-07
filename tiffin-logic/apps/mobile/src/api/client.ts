import { API_BASE_URL } from '../config';

/**
 * The HTTP client: timeouts, readable errors, the bearer token, and one quiet
 * retry after refreshing an expired session.
 */

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details?: string[],
    /** On a 402: which Plus feature the request needed. */
    readonly feature?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Most calls answer in well under a second; planning and chat get longer. */
export const DEFAULT_TIMEOUT_MS = 20_000;
export const SLOW_TIMEOUT_MS = 45_000;

// ---- Session ---------------------------------------------------------------

/**
 * The access token, set by AuthProvider on sign-in/restore and cleared on
 * sign-out. Module-level so every request picks it up without threading props.
 */
let authToken: string | null = null;
export function setAuthToken(token: string | null) {
  authToken = token;
}
export function getAuthToken(): string | null {
  return authToken;
}

/**
 * Called when the server answers 401 to a request that carried a token.
 * Resolves to a fresh access token, or null when the session cannot be saved
 * (the provider then signs the user out). Registered by AuthProvider.
 */
type Refresher = () => Promise<string | null>;
let refresher: Refresher | null = null;
let inflight: Promise<string | null> | null = null;
export function setSessionRefresher(fn: Refresher | null) {
  refresher = fn;
}

/** One refresh at a time: ten requests failing together share a single refresh call. */
function refreshOnce(): Promise<string | null> {
  if (!refresher) return Promise.resolve(null);
  inflight ??= refresher()
    .catch(() => null)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

// ---- Request ---------------------------------------------------------------

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  /** Auth endpoints themselves must never trigger a refresh. */
  skipRefresh?: boolean;
}

async function send(path: string, init: RequestOptions, token: string | null): Promise<Response> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, skipRefresh: _skip, ...rest } = init;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timedOut = false;
  const timer = controller
    ? setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs)
    : null;
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      signal: controller?.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...((rest.headers as Record<string, string> | undefined) ?? {}),
      },
    });
  } catch {
    // Status -1 = took too long, 0 = never reached the server (see logic/errors.ts).
    throw timedOut
      ? new ApiError('The server took too long to answer.', -1)
      : new ApiError('Could not reach the Tiffin Logic server.', 0);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
  const token = authToken;
  let res = await send(path, init, token);

  // An expired access token: refresh once, then replay the request.
  if (res.status === 401 && token && !init.skipRefresh) {
    const fresh = await refreshOnce();
    if (fresh) res = await send(path, init, fresh);
  }

  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // A proxy error page or a half-written response: never crash on it.
    if (!res.ok) throw new ApiError(`Request failed (${res.status})`, res.status);
    throw new ApiError('The server sent something we could not read.', 502);
  }

  if (!res.ok) {
    const message =
      typeof body?.message === 'string'
        ? body.message
        : Array.isArray(body?.message)
          ? 'Please check the highlighted fields.'
          : `Request failed (${res.status})`;
    throw new ApiError(
      message,
      res.status,
      Array.isArray(body?.message) ? body.message : undefined,
      typeof body?.feature === 'string' ? body.feature : undefined,
    );
  }
  return body as T;
}

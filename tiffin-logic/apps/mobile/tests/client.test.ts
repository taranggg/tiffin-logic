import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The client reads the API base URL from config, which asks react-native for
// the platform. Tests run in Node, so stand in for it.
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));

const { ApiError, request, setAuthToken, setSessionRefresher } = await import('../src/api/client');

type Call = { url: string; auth: string | undefined };

function respond(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) } as Response;
}

describe('api client session refresh', () => {
  let calls: Call[];

  beforeEach(() => {
    calls = [];
    setAuthToken(null);
    setSessionRefresher(null);
  });
  afterEach(() => vi.unstubAllGlobals());

  /** A server that accepts only `valid` as the bearer token. */
  function server(valid: string) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        const auth = (init.headers as Record<string, string>).Authorization;
        calls.push({ url, auth });
        return auth === `Bearer ${valid}` ? respond(200, { ok: true }) : respond(401, { message: 'Sign in again' });
      }),
    );
  }

  it('refreshes an expired token once and replays the request', async () => {
    server('fresh');
    setAuthToken('stale');
    const refresher = vi.fn(async () => {
      setAuthToken('fresh');
      return 'fresh';
    });
    setSessionRefresher(refresher);

    await expect(request('/plans')).resolves.toEqual({ ok: true });
    expect(refresher).toHaveBeenCalledTimes(1);
    expect(calls.map((c) => c.auth)).toEqual(['Bearer stale', 'Bearer fresh']);
  });

  it('shares one refresh between requests that fail together', async () => {
    server('fresh');
    setAuthToken('stale');
    let resolve!: (t: string) => void;
    const refresher = vi.fn(() => new Promise<string>((r) => (resolve = r)));
    setSessionRefresher(refresher);

    const all = Promise.all([request('/a'), request('/b'), request('/c')]);
    await vi.waitFor(() => expect(refresher).toHaveBeenCalled());
    resolve('fresh');
    await expect(all).resolves.toHaveLength(3);
    expect(refresher).toHaveBeenCalledTimes(1);
  });

  it('surfaces the 401 when the session cannot be refreshed', async () => {
    server('fresh');
    setAuthToken('stale');
    setSessionRefresher(async () => null);
    const error = await request('/plans').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as InstanceType<typeof ApiError>).status).toBe(401);
    expect(calls).toHaveLength(1);
  });

  it('never refreshes for guests or for the auth endpoints themselves', async () => {
    server('fresh');
    const refresher = vi.fn(async () => 'fresh');
    setSessionRefresher(refresher);

    await request('/plans').catch(() => undefined); // guest: no token sent
    setAuthToken('stale');
    await request('/auth/refresh', { method: 'POST', skipRefresh: true }).catch(() => undefined);
    expect(refresher).not.toHaveBeenCalled();
  });

  it('turns a network failure into a status-0 ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    const error = await request('/health').catch((e: unknown) => e);
    expect((error as InstanceType<typeof ApiError>).status).toBe(0);
  });
});

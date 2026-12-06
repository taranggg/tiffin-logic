import { describe, expect, it, vi } from 'vitest';
import { SupabasePlansRepository } from '../src/plans/supabase-plans.repository.js';

/**
 * Regression test from a real bug found by running the API against a live
 * Supabase project: a non-UUID plan id made Postgres throw 22P02, surfacing as
 * a 500. A stale link must be a 404.
 */
describe('SupabasePlansRepository id guard', () => {
  const spyFetch = () => vi.fn(async () => ({ ok: true, status: 200, text: async () => '[]' }) as unknown as Response);

  it('returns null (→ 404) for a malformed id without querying the database', async () => {
    const impl = spyFetch();
    const repo = new SupabasePlansRepository({ url: 'https://x.supabase.co', key: 'k' }, impl as unknown as typeof fetch);
    expect(await repo.findById('does-not-exist')).toBeNull();
    expect(await repo.findById('123')).toBeNull();
    expect(impl).not.toHaveBeenCalled();
  });

  it('returns false for a malformed id on delete without querying the database', async () => {
    const impl = spyFetch();
    const repo = new SupabasePlansRepository({ url: 'https://x.supabase.co', key: 'k' }, impl as unknown as typeof fetch);
    expect(await repo.delete('not-a-uuid')).toBe(false);
    expect(impl).not.toHaveBeenCalled();
  });

  it('does query the database for a well-formed uuid', async () => {
    const impl = spyFetch();
    const repo = new SupabasePlansRepository({ url: 'https://x.supabase.co', key: 'k' }, impl as unknown as typeof fetch);
    await repo.findById('41138a77-d4a5-44a2-91b2-5ff807a93d7b');
    expect(impl).toHaveBeenCalledTimes(1);
  });
});

#!/usr/bin/env node
/**
 * Two test accounts for trying the app on each tier:
 *
 *   Free  tiffin.free@example.com  /  TiffinFree#2026   (free tier: limits and locks)
 *   Plus  tiffin.plus@example.com  /  TiffinPlus#2026   (everything unlocked)
 *
 * Idempotent: creates the users if missing (pre-confirmed, via the Admin API),
 * resets their passwords if they exist, and sets their subscription rows. The
 * Plus row is store "test" and runs ten years. Reads apps/api/.env; run from
 * apps/api:   npm run seed:test-accounts
 *
 * Never point this at a production project you share with real users: it
 * grants Plus without payment.
 */
import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');
const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error(
    'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (apps/api/.env). Test accounts need Supabase Auth.',
  );
  process.exit(1);
}

// Same rule as SupabaseRestClient: new sb_secret_ keys go only in `apikey`.
const headers = {
  apikey: key,
  ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
  'Content-Type': 'application/json',
};

const ACCOUNTS = [
  { email: 'tiffin.free@example.com', password: 'TiffinFree#2026', tier: 'free' },
  { email: 'tiffin.plus@example.com', password: 'TiffinPlus#2026', tier: 'plus' },
];

async function call(path, init = {}) {
  const res = await fetch(`${url}${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status}: ${text.slice(0, 300)}`);
  return body;
}

async function findUser(email) {
  for (let page = 1; page <= 50; page++) {
    const body = await call(`/auth/v1/admin/users?page=${page}&per_page=200`);
    const users = body?.users ?? [];
    const hit = users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return hit;
    if (users.length < 200) return null;
  }
  return null;
}

async function ensureUser({ email, password }) {
  const existing = await findUser(email);
  if (existing) {
    await call(`/auth/v1/admin/users/${existing.id}`, {
      method: 'PUT',
      body: JSON.stringify({ password, email_confirm: true }),
    });
    return { id: existing.id, created: false };
  }
  const created = await call('/auth/v1/admin/users', {
    method: 'POST',
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  return { id: created.id ?? created.user?.id, created: true };
}

async function setTier(userId, tier) {
  const row =
    tier === 'plus'
      ? {
          user_id: userId,
          plan: 'plus',
          status: 'active',
          renews_at: new Date(Date.now() + 10 * 365 * 24 * 3600_000).toISOString(),
          store: 'test',
        }
      : { user_id: userId, plan: 'free', status: 'active', renews_at: null, store: null };
  await call('/rest/v1/subscriptions?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify([row]),
  });
}

for (const account of ACCOUNTS) {
  const { id, created } = await ensureUser(account);
  await setTier(id, account.tier);
  console.log(`${account.tier.padEnd(4)}  ${account.email}  ${created ? 'created' : 'password reset'}  (${id})`);
}
console.log('\nSign in with:');
for (const a of ACCOUNTS) console.log(`  ${a.tier === 'plus' ? 'Plus' : 'Free'}: ${a.email} / ${a.password}`);

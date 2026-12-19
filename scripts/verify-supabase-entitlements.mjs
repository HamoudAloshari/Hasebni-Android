import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const migration = readFileSync('supabase/migrations/202612190001_hasebni_cloud_entitlements.sql', 'utf8');
const fn = readFileSync('supabase/functions/claim-pro-trial/index.ts', 'utf8');

for (const table of ['hasebni_trial_claims', 'hasebni_device_links', 'hasebni_licenses']) {
  assert.match(migration, new RegExp('create table if not exists public\\.' + table));
  assert.match(migration, new RegExp('alter table public\\.' + table + ' enable row level security'));
}
assert.match(migration, /user_id uuid not null unique references auth\\.users/);
assert.match(migration, /device_hash text not null unique/);
assert.match(fn, /auth\\.getUser\\(token\\)/);
assert.match(fn, /SUPABASE_SERVICE_ROLE_KEY/);
assert.match(fn, /crypto\\.subtle\\.digest\\("SHA-256"/);
assert.match(fn, /error\\.code === "23505"/);
assert.match(fn, /setMonth\\(expires\\.getMonth\\(\\) \\+ 6\\)/);
assert.match(fn, /account_already_claimed/);
assert.match(fn, /device_already_claimed/);
assert.doesNotMatch(fn, /Access-Control-Allow-Origin["']?\\s*:\\s*["']https?:/);
console.log('Supabase entitlement foundation static checks passed.');

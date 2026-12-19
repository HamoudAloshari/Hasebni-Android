import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const migration = readFileSync('supabase/migrations/202612190001_hasebni_cloud_entitlements.sql', 'utf8');
const fn = readFileSync('supabase/functions/claim-pro-trial/index.ts', 'utf8');

for (const table of ['hasebni_trial_claims', 'hasebni_device_links', 'hasebni_licenses']) {
  assert.ok(migration.includes('create table if not exists public.' + table), 'missing table: ' + table);
  assert.ok(migration.includes('alter table public.' + table + ' enable row level security'), 'RLS missing: ' + table);
}
assert.ok(migration.includes('user_id uuid not null unique references auth.users'));
assert.ok(migration.includes('device_hash text not null unique'));
assert.ok(fn.includes('auth.getUser(token)'));
assert.ok(fn.includes('SUPABASE_SERVICE_ROLE_KEY'));
assert.ok(fn.includes('crypto.subtle.digest("SHA-256"'));
assert.ok(fn.includes('insertError.code === "23505"'));
assert.ok(fn.includes('expires.setMonth(expires.getMonth() + 6)'));
assert.ok(fn.includes('account_already_claimed'));
assert.ok(fn.includes('device_already_claimed'));
assert.ok(fn.includes('"Access-Control-Allow-Origin": "*"'));
console.log('Supabase entitlement foundation static checks passed.');

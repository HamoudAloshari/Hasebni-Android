-- Hasebni cloud identity and PRO entitlement foundation.
-- Client roles cannot read or write entitlement rows directly; Edge Functions use service role.
create extension if not exists pgcrypto;

create table if not exists public.hasebni_trial_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  device_hash text not null unique,
  email_at_claim text,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.hasebni_device_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_hash text not null unique,
  linked_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique(user_id, device_hash)
);

create table if not exists public.hasebni_licenses (
  id uuid primary key default gen_random_uuid(),
  license_hash text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  device_hash text,
  status text not null default 'active' check (status in ('active','revoked','expired')),
  starts_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.hasebni_trial_claims enable row level security;
alter table public.hasebni_device_links enable row level security;
alter table public.hasebni_licenses enable row level security;

-- Deliberately no client-facing policies. Only trusted Edge Functions with service role
-- may read/write these tables. Never ship the service-role/secret key in the APK.

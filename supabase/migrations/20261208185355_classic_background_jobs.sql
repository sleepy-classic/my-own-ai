create extension if not exists pg_cron;

create table if not exists public.classic_background_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null check (provider in ('google', 'openrouter')),
  model text not null,
  key_ciphertext text not null,
  key_iv text not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.classic_background_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  provider text not null check (provider in ('google', 'openrouter')),
  model text not null,
  status text not null default 'queued' check (status in ('queued', 'working', 'completed', 'failed', 'cancelled')),
  stage text not null default 'Queued',
  progress integer not null default 0 check (progress between 0 and 100),
  system_prompt text not null,
  messages jsonb not null default '[]'::jsonb check (jsonb_typeof(messages) = 'array'),
  workspace jsonb not null default '{}'::jsonb check (jsonb_typeof(workspace) = 'object'),
  workspace_base jsonb not null default '{}'::jsonb check (jsonb_typeof(workspace_base) = 'object'),
  result text,
  error text,
  step_count integer not null default 0,
  run_count integer not null default 0,
  failure_count integer not null default 0,
  lease_until timestamptz,
  cancel_requested boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz
);

create index if not exists classic_background_jobs_queue_idx
  on public.classic_background_jobs (status, created_at);
create index if not exists classic_background_jobs_user_idx
  on public.classic_background_jobs (user_id, created_at desc);
create index if not exists classic_background_jobs_lease_idx
  on public.classic_background_jobs (lease_until)
  where status = 'working';

alter table public.classic_background_credentials enable row level security;
alter table public.classic_background_jobs enable row level security;

revoke all on table public.classic_background_credentials from anon, authenticated;
revoke all on table public.classic_background_jobs from anon, authenticated;
grant all on table public.classic_background_credentials to service_role;
grant all on table public.classic_background_jobs to service_role;

create or replace function public.classic_background_secret(secret_name text)
returns text
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = secret_name
  limit 1;
$$;

revoke all on function public.classic_background_secret(text) from public, anon, authenticated;
grant execute on function public.classic_background_secret(text) to service_role;

create or replace function public.claim_classic_background_job()
returns setof public.classic_background_jobs
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with candidate as (
    select j.id
    from public.classic_background_jobs as j
    where j.cancel_requested = false
      and (
        j.status = 'queued'
        or (j.status = 'working' and j.lease_until < clock_timestamp())
      )
    order by j.created_at asc
    for update skip locked
    limit 1
  )
  update public.classic_background_jobs as j
  set status = 'working',
      stage = case when j.step_count = 0 then 'Starting background run' else 'Resuming from checkpoint' end,
      lease_until = clock_timestamp() + interval '140 seconds',
      run_count = j.run_count + 1,
      started_at = coalesce(j.started_at, clock_timestamp()),
      updated_at = clock_timestamp()
  from candidate
  where j.id = candidate.id
  returning j.*;
end;
$$;

revoke all on function public.claim_classic_background_job() from public, anon, authenticated;
grant execute on function public.claim_classic_background_job() to service_role;

do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'classic_background_encryption_key') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'classic_background_encryption_key',
      'AES-256-GCM key for opt-in encrypted Classic background provider credentials'
    );
  end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'classic_background_worker_token') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'Private authentication token used only by the Classic scheduled worker'
    );
  end if;
end;
$$;
-- Classic · plain-word schedules (Stage 12, feature 6)
-- Run this once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- It creates the tables, row-level security, the due-schedule function, the run log
-- and the cron job. The worker is an Edge Function (see SUPABASE_STAGE11.md).

create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

-- One saved schedule per row. Days use ISO numbers: 1 = Monday ... 7 = Sunday.
create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null check (char_length(prompt) between 1 and 2000),
  task text not null check (char_length(task) between 1 and 2000),
  days smallint[] not null check (array_length(days, 1) between 1 and 7),
  time_of_day time not null,
  timezone text not null default 'UTC',
  enabled boolean not null default true,
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists schedules_due_idx
  on public.schedules (time_of_day)
  where enabled;

create index if not exists schedules_user_idx
  on public.schedules (user_id, created_at desc);

alter table public.schedules enable row level security;
alter table public.schedules force row level security;

drop policy if exists "schedules read own" on public.schedules;
create policy "schedules read own"
  on public.schedules for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "schedules insert own" on public.schedules;
create policy "schedules insert own"
  on public.schedules for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "schedules update own" on public.schedules;
create policy "schedules update own"
  on public.schedules for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "schedules delete own" on public.schedules;
create policy "schedules delete own"
  on public.schedules for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- What the worker produced. The app reads its own rows and shows them as
-- "ran in the background".
create table if not exists public.schedule_runs (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid references public.schedules(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  task text not null,
  model text not null default '',
  text text not null default '',
  error text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists schedule_runs_user_idx
  on public.schedule_runs (user_id, created_at desc);

alter table public.schedule_runs enable row level security;
alter table public.schedule_runs force row level security;

drop policy if exists "schedule runs read own" on public.schedule_runs;
create policy "schedule runs read own"
  on public.schedule_runs for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "schedule runs delete own" on public.schedule_runs;
create policy "schedule runs delete own"
  on public.schedule_runs for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Only the worker (service role) writes runs; there is no insert policy for clients.

create or replace function public.schedules_touch()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists schedules_touch on public.schedules;
create trigger schedules_touch
  before update on public.schedules
  for each row execute function public.schedules_touch();

-- Rows that are due right now, in each row's own timezone.
-- Only the service role (the worker) may call this.
create or replace function public.schedules_due(at_time timestamptz default now())
returns setof public.schedules
language sql
security definer
set search_path = public, pg_temp
as $$
  select s.*
  from public.schedules s
  where s.enabled
    and extract(isodow from (at_time at time zone s.timezone))::int = any (s.days)
    and (at_time at time zone s.timezone)::time >= s.time_of_day
    and (at_time at time zone s.timezone)::time < s.time_of_day + interval '5 minutes'
    and (s.last_run_at is null or s.last_run_at < at_time - interval '50 minutes');
$$;

revoke all on function public.schedules_due(timestamptz) from public;
revoke all on function public.schedules_due(timestamptz) from anon;
revoke all on function public.schedules_due(timestamptz) from authenticated;
grant execute on function public.schedules_due(timestamptz) to service_role;

-- The worker marks a row as run so the next cron pass does not run it twice.
create or replace function public.schedules_mark_run(row_id uuid, ran_at timestamptz default now())
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.schedules
     set last_run_at = ran_at
   where id = row_id;
$$;

revoke all on function public.schedules_mark_run(uuid, timestamptz) from public;
revoke all on function public.schedules_mark_run(uuid, timestamptz) from anon;
revoke all on function public.schedules_mark_run(uuid, timestamptz) from authenticated;
grant execute on function public.schedules_mark_run(uuid, timestamptz) to service_role;

-- Cron every five minutes. Before this job can work, store the worker URL and
-- the shared worker secret in Vault (SQL Editor):
--   select vault.create_secret('https://<PROJECT-REF>.supabase.co/functions/v1/classic-schedule-worker', 'classic_worker_url');
--   select vault.create_secret('<LONG-RANDOM-SECRET>', 'classic_worker_key');
select cron.unschedule('classic-schedules')
where exists (select 1 from cron.job where jobname = 'classic-schedules');

select cron.schedule(
  'classic-schedules',
  '*/5 * * * *',
  $cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'classic_worker_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-worker-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'classic_worker_key')
    ),
    body := jsonb_build_object('action', 'run-due')
  ) as request_id;
  $cron$
);

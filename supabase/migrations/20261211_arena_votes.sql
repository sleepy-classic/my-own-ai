-- Classic · model arena votes (Stage 12, feature 3)
-- The app keeps wins in this browser. This table is ready for the later step
-- that syncs votes across devices. The app does not call it yet.
-- Run it in the Supabase dashboard: SQL Editor → New query → paste → Run.

create table if not exists public.arena_votes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null check (char_length(prompt) between 1 and 4000),
  model_a text not null check (char_length(model_a) between 1 and 200),
  model_b text not null check (char_length(model_b) between 1 and 200),
  winner text not null check (winner in ('a', 'b', 'tie')),
  created_at timestamptz not null default now()
);

create index if not exists arena_votes_user_idx
  on public.arena_votes (user_id, created_at desc);

alter table public.arena_votes enable row level security;
alter table public.arena_votes force row level security;

drop policy if exists "arena votes read own" on public.arena_votes;
create policy "arena votes read own"
  on public.arena_votes for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "arena votes insert own" on public.arena_votes;
create policy "arena votes insert own"
  on public.arena_votes for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "arena votes delete own" on public.arena_votes;
create policy "arena votes delete own"
  on public.arena_votes for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- No update policy: a vote is a fact and is not rewritten.

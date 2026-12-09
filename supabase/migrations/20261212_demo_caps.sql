-- Classic · demo caps for the hosted chat function (Stage 11)
-- Run this once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- The counters are written only by the Edge Function with the service role.
-- Row-level security is on; a signed-in person can read only their own row.

create table if not exists public.demo_visitors (
  visitor_id text primary key,
  day date not null default current_date,
  calls integer not null default 0 check (calls >= 0),
  cents integer not null default 0 check (cents >= 0),
  updated_at timestamptz not null default now()
);

alter table public.demo_visitors enable row level security;
alter table public.demo_visitors force row level security;

drop policy if exists "demo visitors read own" on public.demo_visitors;
create policy "demo visitors read own"
  on public.demo_visitors for select
  to authenticated
  using (visitor_id = (select auth.uid())::text);

-- No insert, update or delete policy for clients: only the service role writes.

create table if not exists public.demo_spend (
  id boolean primary key default true check (id),
  cents integer not null default 0 check (cents >= 0),
  budget_cents integer not null default 100 check (budget_cents >= 0),
  updated_at timestamptz not null default now()
);

insert into public.demo_spend (id) values (true) on conflict (id) do nothing;

alter table public.demo_spend enable row level security;
alter table public.demo_spend force row level security;

-- No policies at all: a browser cannot read the spend or change the budget.

-- Reserve one call before the provider request. Returns
-- {ok:true, used, limit, spent, budget} or {ok:false, reason, ...}.
create or replace function public.demo_reserve(
  p_visitor text,
  p_day date,
  p_cents integer,
  p_per_day integer,
  p_budget_cents integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_calls integer := 0;
  v_day date;
  v_spent integer := 0;
  v_cost integer := greatest(coalesce(p_cents, 0), 0);
begin
  if p_visitor is null or length(p_visitor) < 8 then
    return jsonb_build_object('ok', false, 'reason', 'bad_visitor');
  end if;

  insert into public.demo_spend (id) values (true) on conflict (id) do nothing;
  select cents into v_spent from public.demo_spend where id = true for update;
  if v_spent is null then v_spent := 0; end if;

  if v_spent + v_cost > greatest(p_budget_cents, 0) then
    return jsonb_build_object('ok', false, 'reason', 'budget',
      'spent', v_spent, 'budget', greatest(p_budget_cents, 0));
  end if;

  select calls, day into v_calls, v_day
    from public.demo_visitors where visitor_id = p_visitor for update;
  if not found then
    v_calls := 0;
    v_day := p_day;
  end if;
  if v_day is distinct from p_day then v_calls := 0; end if;

  if v_calls >= greatest(p_per_day, 0) then
    return jsonb_build_object('ok', false, 'reason', 'daily',
      'used', v_calls, 'limit', greatest(p_per_day, 0));
  end if;

  insert into public.demo_visitors (visitor_id, day, calls, cents, updated_at)
  values (p_visitor, p_day, 1, v_cost, now())
  on conflict (visitor_id) do update
    set day = excluded.day,
        calls = excluded.calls,
        cents = excluded.cents,
        updated_at = now();

  update public.demo_spend
     set cents = cents + v_cost, updated_at = now()
   where id = true;

  return jsonb_build_object('ok', true,
    'used', v_calls + 1, 'limit', greatest(p_per_day, 0),
    'spent', v_spent + v_cost, 'budget', greatest(p_budget_cents, 0));
end;
$$;

revoke all on function public.demo_reserve(text, date, integer, integer, integer) from public;
revoke all on function public.demo_reserve(text, date, integer, integer, integer) from anon;
revoke all on function public.demo_reserve(text, date, integer, integer, integer) from authenticated;
grant execute on function public.demo_reserve(text, date, integer, integer, integer) to service_role;

-- Give one reserved call back when the provider fails, so a failure is never counted.
create or replace function public.demo_refund(
  p_visitor text,
  p_day date,
  p_cents integer
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_cost integer := greatest(coalesce(p_cents, 0), 0);
begin
  update public.demo_visitors
     set calls = greatest(calls - 1, 0),
         cents = greatest(cents - v_cost, 0),
         updated_at = now()
   where visitor_id = p_visitor and day = p_day;

  update public.demo_spend
     set cents = greatest(cents - v_cost, 0), updated_at = now()
   where id = true;
end;
$$;

revoke all on function public.demo_refund(text, date, integer) from public;
revoke all on function public.demo_refund(text, date, integer) from anon;
revoke all on function public.demo_refund(text, date, integer) from authenticated;
grant execute on function public.demo_refund(text, date, integer) to service_role;

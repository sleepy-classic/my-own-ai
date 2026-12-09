-- Classic · rooms (Stage 12, feature 19)
-- Invite-only rooms of up to five people, built on the existing Supabase auth.
-- No public rooms and no discovery: a person sees a room only through its code.
-- Run this once in the Supabase dashboard: SQL Editor → New query → paste → Run.

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique check (char_length(invite_code) between 8 and 24),
  closed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.room_members (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null default 'Member',
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null default 'Member',
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists room_members_user_idx
  on public.room_members (user_id);
create index if not exists room_messages_room_idx
  on public.room_messages (room_id, created_at);

alter table public.rooms enable row level security;
alter table public.rooms force row level security;
alter table public.room_members enable row level security;
alter table public.room_members force row level security;
alter table public.room_messages enable row level security;
alter table public.room_messages force row level security;

-- A member check that does not call the row-level rules on room_members again.
create or replace function public.is_room_member(p_room uuid)
returns boolean
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.room_members m
    where m.room_id = p_room and m.user_id = auth.uid()
  );
$$;

revoke all on function public.is_room_member(uuid) from public;
revoke all on function public.is_room_member(uuid) from anon;
grant execute on function public.is_room_member(uuid) to authenticated;

drop policy if exists "rooms read own" on public.rooms;
create policy "rooms read own"
  on public.rooms for select
  to authenticated
  using (closed = false and public.is_room_member(id));

drop policy if exists "rooms delete own" on public.rooms;
create policy "rooms delete own"
  on public.rooms for delete
  to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "room members read own rooms" on public.room_members;
create policy "room members read own rooms"
  on public.room_members for select
  to authenticated
  using (public.is_room_member(room_id));

drop policy if exists "room messages read own rooms" on public.room_messages;
create policy "room messages read own rooms"
  on public.room_messages for select
  to authenticated
  using (public.is_room_member(room_id));

drop policy if exists "room messages insert own" on public.room_messages;
create policy "room messages insert own"
  on public.room_messages for insert
  to authenticated
  with check (user_id = (select auth.uid()) and public.is_room_member(room_id));

drop policy if exists "room messages delete own" on public.room_messages;
create policy "room messages delete own"
  on public.room_messages for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- The name on a message comes from the membership row, not from the browser.
create or replace function public.room_message_name()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  select display_name into new.display_name
    from public.room_members
   where room_id = new.room_id and user_id = new.user_id;
  if new.display_name is null or new.display_name = '' then
    new.display_name := 'Member';
  end if;
  return new;
end;
$$;

drop trigger if exists room_message_name on public.room_messages;
create trigger room_message_name
  before insert on public.room_messages
  for each row execute function public.room_message_name();

-- Create a room. The owner becomes the first member. Returns the code to share.
create or replace function public.room_create(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_id uuid;
  v_code text;
  v_label text;
  i integer;
begin
  if v_owner is null then
    return jsonb_build_object('ok', false, 'message', 'Sign in first.');
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 60 then
    return jsonb_build_object('ok', false, 'message', 'Give the room a name of 2 to 60 characters.');
  end if;

  for i in 1..5 loop
    v_code := lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    begin
      insert into public.rooms (name, owner_id, invite_code)
      values (v_name, v_owner, v_code)
      returning id into v_id;
      exit;
    exception when unique_violation then
      v_id := null;
    end;
  end loop;
  if v_id is null then
    return jsonb_build_object('ok', false, 'message', 'The room could not be created. Try again.');
  end if;

  v_label := coalesce(auth.jwt() ->> 'email', 'Owner');
  insert into public.room_members (room_id, user_id, display_name)
  values (v_id, v_owner, v_label);

  return jsonb_build_object('ok', true, 'id', v_id, 'name', v_name, 'invite_code', v_code, 'owner_id', v_owner);
end;
$$;

revoke all on function public.room_create(text) from public;
revoke all on function public.room_create(text) from anon;
grant execute on function public.room_create(text) to authenticated;

-- Join with a code. The five-person cap is checked here, under a row lock.
create or replace function public.room_join(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_room public.rooms;
  v_count integer;
  v_label text;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'message', 'Sign in first.');
  end if;

  select * into v_room
    from public.rooms
   where invite_code = lower(btrim(coalesce(p_code, '')))
     and closed = false
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'No open room has that code.');
  end if;

  if exists (select 1 from public.room_members where room_id = v_room.id and user_id = v_user) then
    return jsonb_build_object('ok', true, 'already', true, 'id', v_room.id, 'name', v_room.name, 'invite_code', v_room.invite_code);
  end if;

  select count(*) into v_count from public.room_members where room_id = v_room.id;
  if v_count >= 5 then
    return jsonb_build_object('ok', false, 'message', 'This room is full. Five people is the limit.');
  end if;

  v_label := coalesce(auth.jwt() ->> 'email', 'Member');
  insert into public.room_members (room_id, user_id, display_name)
  values (v_room.id, v_user, v_label);

  return jsonb_build_object('ok', true, 'id', v_room.id, 'name', v_room.name, 'invite_code', v_room.invite_code);
end;
$$;

revoke all on function public.room_join(text) from public;
revoke all on function public.room_join(text) from anon;
grant execute on function public.room_join(text) to authenticated;

-- Leave a room. An owner who is alone closes it; an owner with other people cannot leave.
create or replace function public.room_leave(p_room uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_owner uuid;
  v_others integer;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'message', 'Sign in first.');
  end if;

  select owner_id into v_owner from public.rooms where id = p_room;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'That room is gone.');
  end if;

  if v_owner = v_user then
    select count(*) into v_others
      from public.room_members
     where room_id = p_room and user_id <> v_user;
    if v_others > 0 then
      return jsonb_build_object('ok', false, 'message', 'Other people are still here. Ask them to leave first.');
    end if;
    update public.rooms set closed = true where id = p_room;
  end if;

  delete from public.room_members where room_id = p_room and user_id = v_user;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.room_leave(uuid) from public;
revoke all on function public.room_leave(uuid) from anon;
grant execute on function public.room_leave(uuid) to authenticated;

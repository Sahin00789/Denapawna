-- Run this once in your Supabase Dashboard -> SQL Editor -> New query
-- Creates the table used by src/lib/supabase.ts for cloud sync & realtime.

create table if not exists public.khata_states (
  id text primary key,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security (RLS)
alter table public.khata_states enable row level security;

-- NOTE: The current app syncs a single shared row (id = 'default') using the anon key.
-- For quick local/prototype setup, the policy below allows read/write on that row.
-- For production multi-user security, scope rows by auth.uid() and require `to authenticated`.
drop policy if exists "Allow anon access to khata_states default row" on public.khata_states;
create policy "Allow anon access to khata_states default row"
  on public.khata_states
  for all
  using (id = 'default')
  with check (id = 'default');

-- Enable Realtime updates on public.khata_states
alter publication supabase_realtime add table public.khata_states;

-- Registered users table for searching Received From / Given To by Gmail
create table if not exists public.profiles (
  id uuid primary key,
  email text unique not null,
  name text not null,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Allow reading registered profiles" on public.profiles;
create policy "Allow reading registered profiles"
  on public.profiles
  for select
  using (true);

drop policy if exists "Allow authenticated users to upsert own profile" on public.profiles;
create policy "Allow authenticated users to upsert own profile"
  on public.profiles
  for all
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Keep public.profiles synced whenever a user signs up or updates auth metadata
create or replace function public.handle_auth_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, name, updated_at)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      split_part(coalesce(new.email, 'user'), '@', 1)
    ),
    now()
  )
  on conflict (id) do update
  set
    email = excluded.email,
    name = excluded.name,
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_profile_sync on auth.users;
create trigger on_auth_user_profile_sync
  after insert or update on auth.users
  for each row execute function public.handle_auth_user_profile();

-- Backfill existing auth.users into public.profiles
insert into public.profiles (id, email, name, updated_at)
select
  id,
  coalesce(email, ''),
  coalesce(
    raw_user_meta_data->>'full_name',
    raw_user_meta_data->>'name',
    split_part(coalesce(email, 'user'), '@', 1)
  ),
  now()
from auth.users
where email is not null
on conflict (id) do update
set
  email = excluded.email,
  name = excluded.name,
  updated_at = now();

-- Approvals table with WebSocket Realtime support
create table if not exists public.approvals (
  id text primary key,
  title text not null,
  description text,
  requested_by text,
  amount numeric,
  type text not null default 'general',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.approvals enable row level security;

drop policy if exists "Allow access to approvals" on public.approvals;
create policy "Allow access to approvals"
  on public.approvals
  for all
  using (true)
  with check (true);

alter publication supabase_realtime add table public.approvals;

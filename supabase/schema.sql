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

-- Device-bound refresh sessions: one bound session per user per device.
-- src/lib/deviceSession.ts issues a permanent deviceId per browser, stores the
-- Supabase session in a device-namespaced, device-signed envelope, and keeps the
-- refresh token alive on that device. This table lets the server verify and revoke
-- the binding (a session copied to another device will not pass verification).
create table if not exists public.device_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  session_id uuid,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (user_id, device_id)
);

alter table public.device_sessions enable row level security;

drop policy if exists "Users manage own device sessions" on public.device_sessions;
create policy "Users manage own device sessions"
  on public.device_sessions
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Supabase Dashboard -> Authentication -> Sessions (for "never expire on that device"):
--   * Leave "Time-box user sessions" OFF and "Inactivity timeout" OFF
--   * Leave "Single session per user" OFF (so each device keeps its own session)
-- With refresh token rotation enabled (default), refresh tokens never expire and
-- the client's autoRefreshToken + keep-alive renews the session indefinitely on
-- the bound device until sign-out or a password/security change.

-- =====================================================================
-- Phase 2: Globally unique product catalog, batch tracking & movements
-- =====================================================================

create table if not exists public.global_products (
  id uuid primary key default gen_random_uuid(),
  canonical_key text unique not null,
  sku text unique,
  barcode text unique,
  name text not null,
  source_type text not null default 'local' check (source_type in ('company', 'local')),
  manufacturer text not null default '',
  packaging_type text not null default 'loose' check (packaging_type in ('loose', 'packaged')),
  category text not null default 'General',
  base_unit text not null default 'pcs',
  pack_size numeric not null default 1 check (pack_size > 0),
  pack_unit text,
  hsn_code text,
  default_gst_rate numeric not null default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (source_type <> 'company' or length(trim(manufacturer)) > 0),
  check (packaging_type <> 'loose' or pack_size = 1)
);

alter table public.global_products enable row level security;

drop policy if exists "Allow reading global products" on public.global_products;
create policy "Allow reading global products"
  on public.global_products
  for select
  using (true);

drop policy if exists "Allow authenticated users to insert global products" on public.global_products;
create policy "Allow authenticated users to insert global products"
  on public.global_products
  for insert
  to authenticated
  with check (true);

create index if not exists idx_global_products_name_lower
  on public.global_products (lower(name));

create table if not exists public.product_batches (
  id text primary key,
  product_id text not null,
  global_product_id uuid references public.global_products(id),
  batch_code text not null,
  purchase_date date not null default current_date,
  expiry_date date,
  supplier_email text,
  source_tx_id text,
  purchase_rate numeric not null default 0 check (purchase_rate >= 0),
  selling_rate numeric not null default 0 check (selling_rate >= 0),
  mrp numeric,
  purchased_qty numeric not null check (purchased_qty >= 0),
  remaining_qty numeric not null check (remaining_qty >= 0),
  status text not null default 'active'
    check (status in ('active', 'depleted', 'expired', 'closed')),
  notes text,
  created_at timestamptz not null default now(),
  unique (product_id, batch_code)
);

alter table public.product_batches enable row level security;

drop policy if exists "Allow access to product batches" on public.product_batches;
create policy "Allow access to product batches"
  on public.product_batches
  for all
  using (true)
  with check (true);

create index if not exists idx_product_batches_fifo
  on public.product_batches (product_id, status, purchase_date asc, created_at asc);

create table if not exists public.stock_movements (
  id text primary key,
  product_id text not null,
  batch_id text references public.product_batches(id),
  tx_id text,
  type text not null check (type in ('in', 'out', 'adjust', 'return_in', 'return_out')),
  qty numeric not null,
  unit_rate numeric not null default 0,
  date date not null default current_date,
  party text,
  note text,
  created_at timestamptz not null default now()
);

alter table public.stock_movements enable row level security;

drop policy if exists "Allow access to stock movements" on public.stock_movements;
create policy "Allow access to stock movements"
  on public.stock_movements
  for all
  using (true)
  with check (true);

create index if not exists idx_stock_movements_product
  on public.stock_movements (product_id, date desc, created_at desc);

-- =====================================================================
-- Public Store & Product Listings (multi-store lookup by pincode)
-- =====================================================================

create table if not exists public.store_listings (
  id text primary key,
  owner_id uuid references auth.users(id) on delete cascade,
  store_name text not null,
  store_phone text not null default '',
  store_address text not null default '',
  store_city text not null default '',
  store_pincode text not null default '',
  store_map_url text not null default '',
  public_listed boolean not null default true,
  product_name text not null,
  sku text not null default '',
  barcode text not null default '',
  category text not null default 'General',
  source_type text not null default 'local' check (source_type in ('company', 'local')),
  manufacturer text not null default '',
  packaging_type text not null default 'loose' check (packaging_type in ('loose', 'packaged')),
  base_unit text not null default 'pcs',
  pack_size numeric not null default 1 check (pack_size > 0),
  pack_unit text,
  selling_rate numeric not null default 0 check (selling_rate >= 0),
  mrp numeric not null default 0,
  qty numeric not null default 0,
  reorder_level numeric not null default 5,
  updated_at timestamptz not null default now()
);

alter table public.store_listings enable row level security;

drop policy if exists "Allow public read of listed store products" on public.store_listings;
create policy "Allow public read of listed store products"
  on public.store_listings
  for select
  using (public_listed = true);

drop policy if exists "Owners manage own store listings" on public.store_listings;
create policy "Owners manage own store listings"
  on public.store_listings
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists idx_store_listings_pincode
  on public.store_listings (store_pincode, public_listed);

create index if not exists idx_store_listings_product_name
  on public.store_listings (lower(product_name));


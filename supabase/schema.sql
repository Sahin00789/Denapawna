-- Run this once in your Supabase Dashboard -> SQL Editor -> New query
-- Clean, hardened multi-user schema for DenaPawna.
-- Includes:
--   * Per-user isolated khata_states (owner_id = auth.uid())
--   * Authenticated-only profiles (no anonymous email enumeration)
--   * Read-only cross-user sharing via khata_observers
--   * Public bill verification via narrow RPC get_public_bill(bill_id) (never exposes private khata_states)
--   * Public store/product lookup via store_listings
--   * Owner-scoped approvals, product_batches, stock_movements, device_sessions

-- Drop legacy open policies if upgrading from earlier prototype schema
do $$
begin
  if to_regclass('public.khata_states') is not null then
    drop policy if exists "Allow anon access to khata_states default row" on public.khata_states;
  end if;
  if to_regclass('public.profiles') is not null then
    drop policy if exists "Allow reading registered profiles" on public.profiles;
  end if;
  if to_regclass('public.approvals') is not null then
    drop policy if exists "Allow access to approvals" on public.approvals;
  end if;
  if to_regclass('public.product_batches') is not null then
    drop policy if exists "Allow access to product batches" on public.product_batches;
  end if;
  if to_regclass('public.stock_movements') is not null then
    drop policy if exists "Allow access to stock movements" on public.stock_movements;
  end if;
end $$;

-- =====================================================================
-- 1. Khata States (per-user isolated)
-- =====================================================================
create table if not exists public.khata_states (
  id text primary key,
  owner_id uuid references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.khata_states
  add column if not exists owner_id uuid references auth.users(id) on delete cascade;

alter table public.khata_states enable row level security;

drop policy if exists "Owners manage own khata_states" on public.khata_states;
create policy "Owners manage own khata_states"
  on public.khata_states
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists idx_khata_states_owner_id
  on public.khata_states (owner_id);

-- =====================================================================
-- 2. Read-only Observers (cross-user Monitored Khatas)
-- =====================================================================
create table if not exists public.khata_observers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  observer_email text not null,
  observer_name text not null default '',
  role text not null default 'Observer',
  created_at timestamptz not null default now(),
  unique (owner_id, observer_email)
);

alter table public.khata_observers enable row level security;

drop policy if exists "Owners manage own observers" on public.khata_observers;
create policy "Owners manage own observers"
  on public.khata_observers
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "Observers can view own grants" on public.khata_observers;
create policy "Observers can view own grants"
  on public.khata_observers
  for select
  to authenticated
  using (lower(observer_email) = lower(coalesce(auth.jwt()->>'email', '')));

create index if not exists idx_khata_observers_email_lower
  on public.khata_observers (lower(observer_email));

create index if not exists idx_khata_observers_email_exact
  on public.khata_observers (observer_email);

drop policy if exists "Observers read shared khata_states" on public.khata_states;
create policy "Observers read shared khata_states"
  on public.khata_states
  for select
  to authenticated
  using (
    exists (
      select 1 from public.khata_observers o
      where o.owner_id = khata_states.owner_id
        and lower(o.observer_email) = lower(coalesce(auth.jwt()->>'email', ''))
    )
  );

do $$
begin
  alter publication supabase_realtime add table public.khata_states;
exception when duplicate_object then null;
end $$;

-- =====================================================================
-- 3. Public Bills (narrow public verification without exposing khata_states)
-- =====================================================================
create table if not exists public.public_bills (
  bill_id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  bill jsonb not null,
  bill_sig text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.public_bills enable row level security;

drop policy if exists "Owners manage own public bills" on public.public_bills;
create policy "Owners manage own public bills"
  on public.public_bills
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- Narrow lookup RPC: returns ONLY the requested bill_id (prevents listing all bills).
create or replace function public.get_public_bill(p_bill_id text)
returns table (bill_id text, bill jsonb, bill_sig text)
language sql
security definer
set search_path = public
as $$
  select pb.bill_id, pb.bill, pb.bill_sig
  from public.public_bills pb
  where upper(pb.bill_id) = upper(trim(coalesce(p_bill_id, '')))
  limit 1;
$$;

grant execute on function public.get_public_bill(text) to anon, authenticated;

create index if not exists idx_public_bills_upper_id
  on public.public_bills (upper(bill_id));

create index if not exists idx_public_bills_owner_id
  on public.public_bills (owner_id);

-- =====================================================================
-- 4. Registered Profiles (authenticated users only)
-- =====================================================================
create table if not exists public.profiles (
  id uuid primary key,
  email text unique not null,
  name text not null,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Authenticated users read profiles" on public.profiles;
create policy "Authenticated users read profiles"
  on public.profiles
  for select
  to authenticated
  using (true);

drop policy if exists "Allow authenticated users to upsert own profile" on public.profiles;
create policy "Allow authenticated users to upsert own profile"
  on public.profiles
  for all
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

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

-- =====================================================================
-- 5. Approvals (owner-scoped with Realtime)
-- =====================================================================
create table if not exists public.approvals (
  id text primary key,
  owner_id uuid references auth.users(id) on delete cascade,
  title text not null,
  description text,
  requested_by text,
  amount numeric,
  type text not null default 'general',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.approvals
  add column if not exists owner_id uuid references auth.users(id) on delete cascade;

alter table public.approvals enable row level security;

drop policy if exists "Owners manage own approvals" on public.approvals;
create policy "Owners manage own approvals"
  on public.approvals
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create index if not exists idx_approvals_owner_created
  on public.approvals (owner_id, created_at desc);

do $$
begin
  alter publication supabase_realtime add table public.approvals;
exception when duplicate_object then null;
end $$;

-- =====================================================================
-- 6. Device-bound Sessions
-- =====================================================================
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

create index if not exists idx_device_sessions_last_seen
  on public.device_sessions (last_seen_at);

-- =====================================================================
-- 7. Global Product Catalog, Batches & Movements
-- =====================================================================
create table if not exists public.global_products (
  id uuid primary key default gen_random_uuid(),
  canonical_key text unique not null,
  sku text unique,
  barcode text unique,
  name text not null,
  source_type text not null default 'local' check (source_type in ('company', 'local', 'self_made', 'service')),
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

-- Upgrade existing global_products source_type check constraint idempotently
do $$
declare
  c_name text;
begin
  select con.conname into c_name
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'global_products'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) like '%source_type%company%local%';
  if c_name is not null then
    execute format('alter table public.global_products drop constraint %I', c_name);
  end if;
  alter table public.global_products
    add constraint global_products_source_type_check
    check (source_type in ('company', 'local', 'self_made', 'service'));
exception when duplicate_object then null;
end $$;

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
  with check (created_by = auth.uid());

create index if not exists idx_global_products_name_lower
  on public.global_products (lower(name));

create table if not exists public.product_batches (
  id text primary key,
  owner_id uuid references auth.users(id) on delete cascade,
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
  unique (owner_id, product_id, batch_code)
);

alter table public.product_batches
  add column if not exists owner_id uuid references auth.users(id) on delete cascade;

alter table public.product_batches enable row level security;

drop policy if exists "Owners manage own product batches" on public.product_batches;
create policy "Owners manage own product batches"
  on public.product_batches
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop index if exists idx_product_batches_fifo;
create index if not exists idx_product_batches_fifo
  on public.product_batches (owner_id, product_id, status, purchase_date asc, created_at asc);

create table if not exists public.stock_movements (
  id text primary key,
  owner_id uuid references auth.users(id) on delete cascade,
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

alter table public.stock_movements
  add column if not exists owner_id uuid references auth.users(id) on delete cascade;

alter table public.stock_movements enable row level security;

drop policy if exists "Owners manage own stock movements" on public.stock_movements;
create policy "Owners manage own stock movements"
  on public.stock_movements
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop index if exists idx_stock_movements_product;
create index if not exists idx_stock_movements_product
  on public.stock_movements (owner_id, product_id, date desc, created_at desc);

-- =====================================================================
-- 8. Public Store & Product Listings (multi-store lookup by pincode)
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
  source_type text not null default 'local' check (source_type in ('company', 'local', 'self_made', 'service')),
  manufacturer text not null default '',
  packaging_type text not null default 'loose' check (packaging_type in ('loose', 'packaged')),
  base_unit text not null default 'pcs',
  pack_size numeric not null default 1 check (pack_size > 0),
  pack_unit text,
  selling_rate numeric not null default 0 check (selling_rate >= 0),
  mrp numeric not null default 0,
  qty numeric not null default 0,
  reorder_level numeric not null default 5,
  images jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.store_listings add column if not exists images jsonb not null default '[]'::jsonb;

-- Upgrade existing store_listings source_type check constraint idempotently
do $$
declare
  c_name text;
begin
  select con.conname into c_name
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'store_listings'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) like '%source_type%company%local%';
  if c_name is not null then
    execute format('alter table public.store_listings drop constraint %I', c_name);
  end if;
  alter table public.store_listings
    add constraint store_listings_source_type_check
    check (source_type in ('company', 'local', 'self_made', 'service'));
exception when duplicate_object then null;
end $$;

create index if not exists idx_store_listings_public_source_type
  on public.store_listings (source_type)
  where public_listed = true;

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

drop index if exists idx_store_listings_pincode;

create index if not exists idx_store_listings_pincode_prefix
  on public.store_listings (store_pincode text_pattern_ops)
  where public_listed = true;

create index if not exists idx_store_listings_public_instock_rate
  on public.store_listings (selling_rate asc)
  where public_listed = true and qty > 0;

create index if not exists idx_store_listings_public_updated
  on public.store_listings (updated_at desc)
  where public_listed = true;

create index if not exists idx_store_listings_public_search
  on public.store_listings (public_listed, store_pincode, selling_rate);

create index if not exists idx_store_listings_owner_id
  on public.store_listings (owner_id);

create extension if not exists pg_trgm;

drop index if exists idx_store_listings_product_name;
create index if not exists idx_store_listings_product_name
  on public.store_listings (lower(product_name));

create index if not exists idx_store_listings_product_trgm
  on public.store_listings using gin (product_name gin_trgm_ops);

create index if not exists idx_store_listings_manufacturer_trgm
  on public.store_listings using gin (manufacturer gin_trgm_ops);

create index if not exists idx_store_listings_category_trgm
  on public.store_listings using gin (category gin_trgm_ops);

create index if not exists idx_store_listings_sku_trgm
  on public.store_listings using gin (sku gin_trgm_ops);

create index if not exists idx_store_listings_barcode_trgm
  on public.store_listings using gin (barcode gin_trgm_ops);

create index if not exists idx_store_listings_store_name_trgm
  on public.store_listings using gin (store_name gin_trgm_ops);

create index if not exists idx_store_listings_store_city_trgm
  on public.store_listings using gin (store_city gin_trgm_ops);

create index if not exists idx_profiles_email_trgm
  on public.profiles using gin (email gin_trgm_ops);

create index if not exists idx_profiles_name_trgm
  on public.profiles using gin (name gin_trgm_ops);

-- =====================================================================
-- 9. Shared Product Image Cache (reduces Unsplash/Pixabay API requests)
-- =====================================================================
create table if not exists public.product_image_cache (
  query_key text primary key,
  images jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.product_image_cache enable row level security;

drop policy if exists "Public read product image cache" on public.product_image_cache;
create policy "Public read product image cache"
  on public.product_image_cache
  for select
  using (true);

drop policy if exists "Auth insert product image cache" on public.product_image_cache;
create policy "Auth insert product image cache"
  on public.product_image_cache
  for insert
  with check (auth.uid() is not null);

drop policy if exists "Auth update product image cache" on public.product_image_cache;
create policy "Auth update product image cache"
  on public.product_image_cache
  for update
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

-- =====================================================================
-- 10. Optional Maintenance Helper (run periodically via Supabase Cron)
-- =====================================================================
create or replace function public.cleanup_stale_records()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.device_sessions
  where (revoked_at is not null and revoked_at < now() - interval '30 days')
     or last_seen_at < now() - interval '90 days';

  delete from public.approvals
  where status in ('approved', 'rejected')
    and updated_at < now() - interval '90 days';

  delete from public.product_image_cache
  where updated_at < now() - interval '60 days';
end;
$$;

-- =====================================================================
-- 11. Normalized Transactions Table (Phase 2 migration target from JSONB)
--     Allows single-row writes & date-range queries instead of full JSONB rewrites.
-- =====================================================================
create table if not exists public.transactions (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  tx_type text not null check (tx_type in ('in', 'out')),
  entry_kind text not null default 'product' check (entry_kind in ('product', 'service', 'cash')),
  tx_date date not null default current_date,
  party_name text not null default '',
  party_email text not null default '',
  amount numeric not null default 0 check (amount >= 0),
  paid_amount numeric not null default 0 check (paid_amount >= 0),
  credit_amount numeric not null default 0 check (credit_amount >= 0),
  settled_amount numeric not null default 0 check (settled_amount >= 0),
  mode text not null default '',
  is_due_settlement boolean not null default false,
  settlement_kind text,
  notes text not null default '',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.transactions enable row level security;

drop policy if exists "Owners manage own transactions" on public.transactions;
create policy "Owners manage own transactions"
  on public.transactions
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "Observers read shared transactions" on public.transactions;
create policy "Observers read shared transactions"
  on public.transactions
  for select
  to authenticated
  using (
    exists (
      select 1 from public.khata_observers o
      where o.owner_id = transactions.owner_id
        and lower(o.observer_email) = lower(coalesce(auth.jwt()->>'email', ''))
    )
  );

create index if not exists idx_transactions_owner_date
  on public.transactions (owner_id, tx_date desc, created_at desc);

create index if not exists idx_transactions_owner_type_date
  on public.transactions (owner_id, tx_type, tx_date desc);

alter table public.transactions
  add column if not exists entry_kind text not null default 'product';

do $$
begin
  alter table public.transactions
    add constraint transactions_entry_kind_check
    check (entry_kind in ('product', 'service', 'cash'));
exception when duplicate_object then null;
end $$;

create index if not exists idx_transactions_owner_kind_date
  on public.transactions (owner_id, entry_kind, tx_date desc);

-- =====================================================================
-- 12. Weekly Automated Cleanup via pg_cron (runs only if pg_cron is enabled)
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('denapawna_weekly_cleanup')
    where exists (select 1 from cron.job where jobname = 'denapawna_weekly_cleanup');

    perform cron.schedule(
      'denapawna_weekly_cleanup',
      '0 3 * * 0',
      'select public.cleanup_stale_records();'
    );
  end if;
exception when others then
  null;
end $$;

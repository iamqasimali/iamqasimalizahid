-- Private invoicing area for iamqasimali.dev/admin.
-- Run once in the Supabase SQL editor (or with `supabase db push`).
--
-- Security model
-- * Every table has row-level security on, and the anon role gets nothing.
-- * A row is readable and writable only by the signed-in user who owns it
--   (owner_id = auth.uid()) AND only if that user is in public.allowed_users.
--   So even if sign-ups were switched on by mistake, a stranger who signs up
--   can't read, create or change anything.
-- * public.allowed_users has RLS on and no policies: only the SQL editor
--   (service role) can add or remove the one allowed account.
-- * Money is stored in minor units (paisa / cents) as bigint, never floats.
-- * gen_random_uuid() is built into Postgres 13+, so no extension is needed.


-- ---------------------------------------------------------------------------
-- Allow-list
-- ---------------------------------------------------------------------------
create table if not exists public.allowed_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.allowed_users enable row level security;
revoke all on public.allowed_users from anon, authenticated;

create or replace function public.is_allowed()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.allowed_users where user_id = auth.uid());
$$;
revoke all on function public.is_allowed() from public, anon;
grant execute on function public.is_allowed() to authenticated;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Business profile (the "From" block and payment details on each invoice)
-- ---------------------------------------------------------------------------
create table if not exists public.business_profile (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  business_name text not null default '',
  email text not null default '',
  phone text not null default '',
  address text not null default '',
  payment_details text not null default '',
  invoice_prefix text not null default 'INV',
  default_currency text not null default 'USD',
  default_tax_rate numeric(5, 2) not null default 0 check (default_tax_rate >= 0 and default_tax_rate <= 100),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  company text not null default '',
  email text not null default '',
  phone text not null default '',
  address text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists customers_owner_idx on public.customers (owner_id, name);

-- ---------------------------------------------------------------------------
-- Invoices. "Overdue" is not stored: it is a sent invoice whose due date has
-- passed, worked out when the list is shown, so it can never go stale.
-- ---------------------------------------------------------------------------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete restrict,
  number text not null check (length(trim(number)) > 0),
  issue_date date not null default current_date,
  due_date date not null default (current_date + 14),
  currency text not null default 'USD' check (currency in ('USD', 'PKR', 'EUR', 'GBP', 'AED', 'SAR', 'CAD', 'AUD')),
  tax_rate numeric(5, 2) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  status text not null default 'draft' check (status in ('draft', 'sent', 'paid', 'cancelled')),
  paid_on date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_date >= issue_date),
  unique (owner_id, number)
);
create index if not exists invoices_owner_idx on public.invoices (owner_id, issue_date desc);
create index if not exists invoices_customer_idx on public.invoices (customer_id);

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  position integer not null default 0,
  description text not null check (length(trim(description)) > 0),
  quantity numeric(12, 2) not null default 1 check (quantity > 0),
  unit_price_minor bigint not null default 0 check (unit_price_minor >= 0)
);
create index if not exists invoice_items_invoice_idx on public.invoice_items (invoice_id, position);

drop trigger if exists business_profile_touch on public.business_profile;
create trigger business_profile_touch before update on public.business_profile
  for each row execute function public.touch_updated_at();
drop trigger if exists customers_touch on public.customers;
create trigger customers_touch before update on public.customers
  for each row execute function public.touch_updated_at();
drop trigger if exists invoices_touch on public.invoices;
create trigger invoices_touch before update on public.invoices
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.business_profile enable row level security;
alter table public.customers enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;

revoke all on public.business_profile, public.customers, public.invoices, public.invoice_items from anon;
grant select, insert, update, delete on public.business_profile, public.customers, public.invoices, public.invoice_items to authenticated;

drop policy if exists business_profile_owner on public.business_profile;
create policy business_profile_owner on public.business_profile
  for all to authenticated
  using (owner_id = auth.uid() and public.is_allowed())
  with check (owner_id = auth.uid() and public.is_allowed());

drop policy if exists customers_owner on public.customers;
create policy customers_owner on public.customers
  for all to authenticated
  using (owner_id = auth.uid() and public.is_allowed())
  with check (owner_id = auth.uid() and public.is_allowed());

-- An invoice may only point at one of the owner's own customers.
drop policy if exists invoices_owner on public.invoices;
create policy invoices_owner on public.invoices
  for all to authenticated
  using (owner_id = auth.uid() and public.is_allowed())
  with check (
    owner_id = auth.uid()
    and public.is_allowed()
    and exists (select 1 from public.customers c where c.id = customer_id and c.owner_id = auth.uid())
  );

-- A line item may only be attached to one of the owner's own invoices.
drop policy if exists invoice_items_owner on public.invoice_items;
create policy invoice_items_owner on public.invoice_items
  for all to authenticated
  using (owner_id = auth.uid() and public.is_allowed())
  with check (
    owner_id = auth.uid()
    and public.is_allowed()
    and exists (select 1 from public.invoices i where i.id = invoice_id and i.owner_id = auth.uid())
  );

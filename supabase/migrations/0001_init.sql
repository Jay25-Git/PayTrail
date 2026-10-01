-- 0001_init.sql : PayTrail by Nokto, multi-tenant initial schema
-- Never edit this file after it has been applied; add 0002_*.sql instead.

create extension if not exists pg_trgm;
create extension if not exists pgcrypto;

-- ================================================================ tenants
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  created_at  timestamptz not null default now()
);

create table public.businesses (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(trim(name)) > 0),
  owner_id       uuid not null references auth.users (id),
  project_label  text not null default 'Project',   -- what the UI calls a "site" (Site, Project, Branch...)
  created_at     timestamptz not null default now()
);

create table public.business_members (
  business_id  uuid not null references public.businesses (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null default 'member' check (role in ('admin', 'member', 'worker')),
  created_at   timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index business_members_user_idx on public.business_members (user_id);

-- ---------------------------------------------------------------- helpers
-- "Staff" = admin or member. Workers (v2) get their own narrower policies later.
create or replace function public.is_member(bid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.business_members
    where business_id = bid and user_id = auth.uid() and role in ('admin', 'member')
  );
$$;

create or replace function public.is_business_admin(bid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.business_members
    where business_id = bid and user_id = auth.uid() and role = 'admin'
  );
$$;

-- Safe uuid cast for storage paths (returns null instead of raising)
create or replace function public.try_uuid(v text)
returns uuid
language sql
immutable
as $$
  select case
    when v ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then v::uuid
    else null
  end;
$$;

-- Atomic onboarding: creates the business and the caller's admin membership.
create or replace function public.create_business(p_name text, p_project_label text default 'Project')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  bid uuid;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  insert into public.businesses (name, owner_id, project_label)
  values (trim(p_name), uid, coalesce(nullif(trim(p_project_label), ''), 'Project'))
  returning id into bid;
  insert into public.business_members (business_id, user_id, role) values (bid, uid, 'admin');
  insert into public.profiles (id) values (uid) on conflict (id) do nothing;
  return bid;
end;
$$;

-- ================================================================ lookups
create table public.sites (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  name         text not null,
  location     text,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (id, business_id)
);
create index sites_business_idx on public.sites (business_id);

-- business_id null = global starter set shared by all businesses
create table public.categories (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid references public.businesses (id) on delete cascade,
  name         text not null,
  is_active    boolean not null default true,
  sort_order   int not null default 0
);
create unique index categories_name_uniq
  on public.categories (coalesce(business_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

create table public.category_rules (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  keyword      text not null,
  category_id  uuid not null references public.categories (id) on delete cascade,
  created_at   timestamptz not null default now()
);
create index category_rules_business_idx on public.category_rules (business_id);

create table public.payees (
  id                   uuid primary key default gen_random_uuid(),
  business_id          uuid not null references public.businesses (id) on delete cascade,
  name                 text not null,
  upi_id               text,
  phone                text,
  default_category_id  uuid references public.categories (id) on delete set null,
  is_personal          boolean not null default false,
  created_at           timestamptz not null default now(),
  unique (id, business_id),
  unique (business_id, upi_id)
);
create index payees_business_idx on public.payees (business_id);
create index payees_name_trgm on public.payees using gin (name gin_trgm_ops);

-- ================================================================ transactions
create table public.transactions (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  amount           numeric(12,2) not null check (amount > 0),
  type             text not null default 'expense' check (type in ('expense', 'advance')),
  status           text not null default 'paid' check (status in ('paid', 'verified', 'pending', 'failed')),
  paid_at          timestamptz not null default now(),
  utr              text,
  payee_id         uuid,
  site_id          uuid,
  category_id      uuid references public.categories (id) on delete set null,
  note             text,
  screenshot_path  text,          -- screenshots bucket: {business_id}/{yyyy}/{mm}/{uuid}.jpg
  screenshot_hash  text,          -- SHA-256 hex
  has_proof        boolean not null default true,
  needs_review     boolean not null default false,
  confidence       numeric(3,2) check (confidence between 0 and 1),
  extraction_raw   jsonb,
  created_by       uuid references auth.users (id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  -- composite FKs keep site/payee inside the same business (MATCH SIMPLE: skipped when null)
  foreign key (site_id, business_id)  references public.sites  (id, business_id),
  foreign key (payee_id, business_id) references public.payees (id, business_id)
);

-- Duplicate guards, per business, live rows only
create unique index transactions_utr_uniq
  on public.transactions (business_id, utr) where utr is not null and deleted_at is null;
create unique index transactions_hash_uniq
  on public.transactions (business_id, screenshot_hash) where screenshot_hash is not null and deleted_at is null;

create index transactions_paid_at_idx on public.transactions (business_id, paid_at desc) where deleted_at is null;
create index transactions_site_idx    on public.transactions (site_id)  where deleted_at is null;
create index transactions_payee_idx   on public.transactions (payee_id) where deleted_at is null;
create index transactions_review_idx  on public.transactions (business_id) where deleted_at is null and needs_review;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger transactions_touch before update on public.transactions
  for each row execute function public.touch_updated_at();

-- v2 (table only; no UI in v1)
create table public.payment_requests (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses (id) on delete cascade,
  requested_by    uuid references auth.users (id),
  site_id         uuid,
  amount          numeric(12,2) check (amount > 0),
  note            text,
  qr_path         text,
  status          text not null default 'open' check (status in ('open', 'paid', 'rejected')),
  transaction_id  uuid references public.transactions (id),
  created_at      timestamptz not null default now(),
  foreign key (site_id, business_id) references public.sites (id, business_id)
);
create index payment_requests_business_idx on public.payment_requests (business_id);

-- ================================================================ audit + reports + usage
create table public.audit_log (
  id           bigint generated always as identity primary key,
  business_id  uuid not null references public.businesses (id) on delete cascade,
  table_name   text not null,
  record_id    uuid,
  action       text not null check (action in ('insert', 'update', 'delete')),
  old_data     jsonb,
  new_data     jsonb,
  actor        uuid,
  created_at   timestamptz not null default now()
);
create index audit_log_business_idx on public.audit_log (business_id, created_at desc);

create or replace function public.log_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_log (business_id, table_name, record_id, action, old_data, new_data, actor)
  values (
    coalesce(new.business_id, old.business_id),
    tg_table_name,
    coalesce(new.id, old.id),
    lower(tg_op),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    auth.uid()
  );
  return coalesce(new, old);
end;
$$;
create trigger transactions_audit after insert or update or delete on public.transactions
  for each row execute function public.log_audit();

create table public.monthly_reports (
  business_id    uuid not null references public.businesses (id) on delete cascade,
  month          text not null check (month ~ '^\d{4}-\d{2}$'),   -- yyyy-mm (IST)
  file_path      text not null,                                   -- reports bucket: {business_id}/{yyyy}/{yyyy-mm}.pdf
  total_amount   numeric(14,2) not null default 0,
  payment_count  int not null default 0,
  emailed_at     timestamptz,
  generated_at   timestamptz not null default now(),
  primary key (business_id, month)
);

-- Vision usage per business per IST month
create table public.usage_log (
  business_id  uuid not null references public.businesses (id) on delete cascade,
  month        text not null check (month ~ '^\d{4}-\d{2}$'),
  extractions  int not null default 0,
  primary key (business_id, month)
);

create or replace function public.increment_extraction(bid uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare n int;
begin
  if not public.is_member(bid) then
    raise exception 'not a member of this business';
  end if;
  insert into public.usage_log (business_id, month, extractions)
  values (bid, to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM'), 1)
  on conflict (business_id, month) do update set extractions = public.usage_log.extractions + 1
  returning extractions into n;
  return n;
end;
$$;

-- ================================================================ views (IST boundaries, RLS applies)
-- Total expenses = status paid|verified and not deleted.
create view public.site_spend with (security_invoker = true) as
select s.business_id, s.id as site_id, s.name as site_name,
       coalesce(sum(t.amount), 0)::numeric(14,2) as total,
       count(t.id) as payment_count
from public.sites s
left join public.transactions t
  on t.site_id = s.id and t.deleted_at is null and t.status in ('paid', 'verified')
group by s.business_id, s.id, s.name;

create view public.payee_totals with (security_invoker = true) as
select p.business_id, p.id as payee_id, p.name as payee_name,
       coalesce(sum(t.amount), 0)::numeric(14,2) as total,
       count(t.id) as payment_count
from public.payees p
left join public.transactions t
  on t.payee_id = p.id and t.deleted_at is null and t.status in ('paid', 'verified')
group by p.business_id, p.id, p.name;

create view public.daily_spend with (security_invoker = true) as
select business_id,
       (paid_at at time zone 'Asia/Kolkata')::date as day,
       sum(amount)::numeric(14,2) as total,
       count(*) as payment_count
from public.transactions
where deleted_at is null and status in ('paid', 'verified')
group by business_id, 2;

create view public.daily_spend_by_category with (security_invoker = true) as
select business_id,
       (paid_at at time zone 'Asia/Kolkata')::date as day,
       category_id,
       sum(amount)::numeric(14,2) as total,
       count(*) as payment_count
from public.transactions
where deleted_at is null and status in ('paid', 'verified')
group by business_id, 2, category_id;

create view public.monthly_spend with (security_invoker = true) as
select business_id,
       to_char(paid_at at time zone 'Asia/Kolkata', 'YYYY-MM') as month,
       type,
       sum(amount)::numeric(14,2) as total,
       count(*) as payment_count
from public.transactions
where deleted_at is null and status in ('paid', 'verified')
group by business_id, 2, type;

-- ================================================================ RLS
alter table public.profiles          enable row level security;
alter table public.businesses        enable row level security;
alter table public.business_members  enable row level security;
alter table public.sites             enable row level security;
alter table public.categories        enable row level security;
alter table public.category_rules    enable row level security;
alter table public.payees            enable row level security;
alter table public.transactions      enable row level security;
alter table public.payment_requests  enable row level security;
alter table public.audit_log         enable row level security;
alter table public.monthly_reports   enable row level security;
alter table public.usage_log         enable row level security;

-- profiles: own row only
create policy profiles_self on public.profiles
  for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- businesses: staff read; business admin edits; creation goes through create_business()
create policy businesses_select on public.businesses
  for select to authenticated using (public.is_member(id) or owner_id = auth.uid());
create policy businesses_update on public.businesses
  for update to authenticated using (public.is_business_admin(id)) with check (public.is_business_admin(id));

-- business_members: see own rows or your business's rows; only admins manage
create policy members_select on public.business_members
  for select to authenticated using (user_id = auth.uid() or public.is_member(business_id));
create policy members_admin_write on public.business_members
  for all to authenticated
  using (public.is_business_admin(business_id)) with check (public.is_business_admin(business_id));

-- tenant tables: staff of the business get full access to its rows
create policy sites_staff on public.sites
  for all to authenticated using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy category_rules_staff on public.category_rules
  for all to authenticated using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy payees_staff on public.payees
  for all to authenticated using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy transactions_staff on public.transactions
  for all to authenticated using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy payment_requests_staff on public.payment_requests
  for all to authenticated using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy monthly_reports_staff on public.monthly_reports
  for all to authenticated using (public.is_member(business_id)) with check (public.is_member(business_id));

-- categories: everyone signed in reads global (null) + own; writes only on own business rows
create policy categories_select on public.categories
  for select to authenticated using (business_id is null or public.is_member(business_id));
create policy categories_write on public.categories
  for all to authenticated
  using (business_id is not null and public.is_member(business_id))
  with check (business_id is not null and public.is_member(business_id));

-- audit_log and usage_log: read-only for staff (written by triggers / security-definer functions)
create policy audit_log_select on public.audit_log
  for select to authenticated using (public.is_member(business_id));
create policy usage_log_select on public.usage_log
  for select to authenticated using (public.is_member(business_id));

-- ================================================================ storage (private buckets)
-- Object paths start with {business_id}/ so the first folder decides access.
insert into storage.buckets (id, name, public)
values ('screenshots', 'screenshots', false), ('reports', 'reports', false)
on conflict (id) do update set public = false;

create policy storage_business_staff on storage.objects
  for all to authenticated
  using (
    bucket_id in ('screenshots', 'reports')
    and public.is_member(public.try_uuid((storage.foldername(name))[1]))
  )
  with check (
    bucket_id in ('screenshots', 'reports')
    and public.is_member(public.try_uuid((storage.foldername(name))[1]))
  );

-- ================================================================ global starter categories
insert into public.categories (business_id, name, sort_order) values
  (null, 'Food', 1), (null, 'Room', 2), (null, 'Travel', 3), (null, 'Fuel', 4),
  (null, 'Labour', 5), (null, 'Freight', 6), (null, 'Materials', 7), (null, 'Other', 99)
on conflict do nothing;

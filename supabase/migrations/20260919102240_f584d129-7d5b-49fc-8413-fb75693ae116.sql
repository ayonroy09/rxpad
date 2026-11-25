-- roles
create type public.app_role as enum ('admin','doctor');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "read own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

-- import jobs
create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  status text not null default 'idle',
  cursor text,
  processed integer not null default 0,
  inserted integer not null default 0,
  updated integer not null default 0,
  total_estimate integer,
  last_error text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind)
);
grant select on public.import_jobs to authenticated;
grant all on public.import_jobs to service_role;
alter table public.import_jobs enable row level security;
create policy "admins read import jobs" on public.import_jobs for select to authenticated
  using (public.has_role(auth.uid(),'admin'));
create trigger import_jobs_touch before update on public.import_jobs
  for each row execute function public.touch_updated_at();

-- footer fields
alter table public.doctor_profiles
  add column if not exists clinic_tagline_en text not null default '',
  add column if not exists clinic_tagline_bn text not null default '',
  add column if not exists show_doctor_in_footer boolean not null default true,
  add column if not exists chamber2_name_bn text not null default '',
  add column if not exists chamber2_address_bn text not null default '',
  add column if not exists chamber2_mobile text not null default '',
  add column if not exists chamber2_visit_time_bn text not null default '';

-- faster medicine search
create extension if not exists pg_trgm;
create index if not exists medicine_catalog_brand_trgm on public.medicine_catalog using gin (brand_name gin_trgm_ops);
create index if not exists medicine_catalog_generic_trgm on public.medicine_catalog using gin (generic_name gin_trgm_ops);
create unique index if not exists medicine_catalog_natural_key
  on public.medicine_catalog (lower(brand_name), lower(strength), lower(manufacturer))
  where owner_id is null;
create index if not exists provider_directory_source_key on public.provider_directory (source_name, source_ref);
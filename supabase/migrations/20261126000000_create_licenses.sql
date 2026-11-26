-- Offline license keys issued from the admin Licenses page.
-- Keys themselves are Ed25519-signed offline (src/lib/license.ts); this table
-- is only the record of what was issued, so admins can resend a key later.
create table if not exists public.licenses (
  id uuid primary key default gen_random_uuid(),
  device_code text not null,
  plan text not null default 'clinic' check (plan in ('clinic', 'admin')),
  expires_on date,
  note text not null default '',
  license_key text not null,
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now()
);

alter table public.licenses enable row level security;

drop policy if exists "admins read licenses" on public.licenses;
create policy "admins read licenses" on public.licenses for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

drop policy if exists "admins insert licenses" on public.licenses;
create policy "admins insert licenses" on public.licenses for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin'));

grant select, insert on public.licenses to authenticated;

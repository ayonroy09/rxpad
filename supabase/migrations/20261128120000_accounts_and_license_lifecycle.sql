-- License revocation + account lifecycle (disable, role change, sign-out).
--
-- Before this migration a license could only be created, never taken away, and
-- the Credentials page could create a login and reset its password but not
-- disable it, change its role or sign it out. Both systems now have an explicit
-- state that an admin can change, and the app reads that state when online.

-- ---------------------------------------------------------------------------
-- 1. Licenses: revocation columns, admin update rights, status/claim RPCs
-- ---------------------------------------------------------------------------

alter table public.licenses
  add column if not exists revoked_at timestamptz,
  add column if not exists revoked_by uuid references auth.users(id) on delete set null,
  add column if not exists revoke_reason text not null default '';

create index if not exists licenses_active_device_idx
  on public.licenses (device_code)
  where revoked_at is null;

drop policy if exists "admins update licenses" on public.licenses;
create policy "admins update licenses" on public.licenses for update to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

grant update on public.licenses to authenticated;

-- Status of a device's newest license, without the key. Any signed-in account
-- may ask (a doctor must be able to learn that their phone was revoked); the
-- key itself never leaves the admin path.
create or replace function public.license_status(_device text)
returns table (
  device_code text,
  plan text,
  expires_on date,
  issued_at timestamptz,
  revoked_at timestamptz,
  revoke_reason text
)
language sql
security definer
set search_path = ''
as $$
  select l.device_code,
         l.plan,
         l.expires_on,
         l.issued_at,
         l.revoked_at,
         l.revoke_reason
  from public.licenses l
  where l.device_code = _device
  order by l.issued_at desc
  limit 1
$$;

revoke all on function public.license_status(text) from public, anon;
grant execute on function public.license_status(text) to authenticated;

-- Records the key the server just signed for a self-service sign-in, and
-- returns the active key if the device already has one. Without this, keys
-- issued through the app were never stored and could never be revoked.
create or replace function public.claim_license(
  _device_code text,
  _license_key text,
  _plan text,
  _note text default ''
)
returns table (license_key text, plan text, expires_on date, created boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_row public.licenses;
begin
  if v_caller is null then
    raise exception 'Sign in first';
  end if;
  if _plan not in ('clinic', 'admin') then
    raise exception 'Unknown plan';
  end if;
  if length(_license_key) < 20 then
    raise exception 'Invalid license key';
  end if;
  if (_plan = 'admin' or _device_code = 'MASTER (any device)')
     and not public.has_role(v_caller, 'admin') then
    raise exception 'Only an admin can issue that license';
  end if;

  select * into v_row
  from public.licenses l
  where l.device_code = _device_code
    and l.revoked_at is null
    and (l.expires_on is null or l.expires_on >= current_date)
  order by l.issued_at desc
  limit 1;

  if found then
    return query select v_row.license_key, v_row.plan, v_row.expires_on, false;
    return;
  end if;

  insert into public.licenses (device_code, plan, expires_on, note, license_key, issued_by)
  values (
    _device_code,
    _plan,
    null,
    left(coalesce(_note, ''), 200),
    _license_key,
    v_caller
  )
  returning * into v_row;

  return query select v_row.license_key, v_row.plan, v_row.expires_on, true;
end;
$$;

revoke all on function public.claim_license(text, text, text, text) from public, anon;
grant execute on function public.claim_license(text, text, text, text) to authenticated;

-- Admin list of licenses joined with the issuing account's email, so the
-- Licenses page can say who a key belongs to instead of a bare UUID.
create or replace function public.admin_license_directory()
returns table (
  id uuid,
  device_code text,
  plan text,
  expires_on date,
  note text,
  license_key text,
  issued_at timestamptz,
  revoked_at timestamptz,
  revoke_reason text,
  owner_email text
)
language sql
security definer
set search_path = ''
as $$
  select l.id,
         l.device_code,
         l.plan,
         l.expires_on,
         l.note,
         l.license_key,
         l.issued_at,
         l.revoked_at,
         l.revoke_reason,
         u.email::text as owner_email
  from public.licenses l
  left join auth.users u on u.id = l.issued_by
  where public.has_role(auth.uid(), 'admin')
  order by l.issued_at desc
$$;

revoke all on function public.admin_license_directory() from public, anon;
grant execute on function public.admin_license_directory() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Accounts: directory with state, disable/enable, role, sign-out
-- ---------------------------------------------------------------------------

drop function if exists public.admin_user_directory();

create or replace function public.admin_user_directory()
returns table (
  user_id uuid,
  email text,
  role public.app_role,
  role_created_at timestamptz,
  last_sign_in_at timestamptz,
  created_at timestamptz,
  active boolean,
  is_self boolean
)
language sql
security definer
set search_path = ''
as $$
  select u.id as user_id,
         u.email::text as email,
         case when bool_or(r.role = 'admin')
              then 'admin'::public.app_role
              else 'doctor'::public.app_role
         end as role,
         min(r.created_at) as role_created_at,
         u.last_sign_in_at,
         u.created_at,
         (u.banned_until is null or u.banned_until <= now()) as active,
         (u.id = auth.uid()) as is_self
  from auth.users u
  join public.user_roles r on r.user_id = u.id
  where public.has_role(auth.uid(), 'admin')
  group by u.id, u.email, u.last_sign_in_at, u.created_at, u.banned_until
  order by min(r.created_at) desc
$$;

revoke all on function public.admin_user_directory() from public, anon;
grant execute on function public.admin_user_directory() to authenticated;

create or replace function public.admin_set_user_active(_email text, _active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_user uuid;
  v_other_admins int;
begin
  if v_caller is null or not public.has_role(v_caller, 'admin') then
    raise exception 'Admins only';
  end if;

  select u.id into v_user from auth.users u where u.email = lower(btrim(_email));
  if v_user is null then
    raise exception 'No user with that username';
  end if;
  if v_user = v_caller and not _active then
    raise exception 'You cannot disable your own login';
  end if;

  if not _active and public.has_role(v_user, 'admin') then
    select count(*) into v_other_admins
    from public.user_roles r
    join auth.users u on u.id = r.user_id
    where r.role = 'admin'
      and u.id <> v_user
      and (u.banned_until is null or u.banned_until <= now());
    if v_other_admins = 0 then
      raise exception 'At least one admin login must stay active';
    end if;
  end if;

  update auth.users
  set banned_until = case when _active then null else 'infinity'::timestamptz end,
      updated_at = now()
  where id = v_user;

  if not _active then
    delete from auth.refresh_tokens where user_id = v_user::text;
    delete from auth.sessions where user_id = v_user;
  end if;
end;
$$;

revoke all on function public.admin_set_user_active(text, boolean) from public, anon;
grant execute on function public.admin_set_user_active(text, boolean) to authenticated;

create or replace function public.admin_set_user_role(_email text, _role public.app_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_user uuid;
  v_other_admins int;
begin
  if v_caller is null or not public.has_role(v_caller, 'admin') then
    raise exception 'Admins only';
  end if;

  select u.id into v_user from auth.users u where u.email = lower(btrim(_email));
  if v_user is null then
    raise exception 'No user with that username';
  end if;
  if v_user = v_caller then
    raise exception 'You cannot change your own role — ask another admin';
  end if;

  if _role <> 'admin' and public.has_role(v_user, 'admin') then
    select count(*) into v_other_admins
    from public.user_roles r
    join auth.users u on u.id = r.user_id
    where r.role = 'admin'
      and u.id <> v_user
      and (u.banned_until is null or u.banned_until <= now());
    if v_other_admins = 0 then
      raise exception 'At least one admin login must stay active';
    end if;
  end if;

  delete from public.user_roles where user_id = v_user;
  insert into public.user_roles (user_id, role) values (v_user, _role);
end;
$$;

revoke all on function public.admin_set_user_role(text, public.app_role) from public, anon;
grant execute on function public.admin_set_user_role(text, public.app_role) to authenticated;

create or replace function public.admin_sign_out_user(_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_user uuid;
begin
  if v_caller is null or not public.has_role(v_caller, 'admin') then
    raise exception 'Admins only';
  end if;

  select u.id into v_user from auth.users u where u.email = lower(btrim(_email));
  if v_user is null then
    raise exception 'No user with that username';
  end if;

  delete from auth.refresh_tokens where user_id = v_user::text;
  delete from auth.sessions where user_id = v_user;
end;
$$;

revoke all on function public.admin_sign_out_user(text) from public, anon;
grant execute on function public.admin_sign_out_user(text) to authenticated;

-- A password reset must also end the sessions that used the old password.
create or replace function public.admin_set_password(_email text, _new_password text)
returns void
language plpgsql
security definer
set search_path = auth, extensions
as $$
declare
  v_caller uuid := auth.uid();
  v_user uuid;
begin
  if v_caller is null or not public.has_role(v_caller, 'admin') then
    raise exception 'Admins only';
  end if;
  if length(_new_password) < 8 then
    raise exception 'Password must be at least 8 characters';
  end if;

  update auth.users
  set encrypted_password = extensions.crypt(_new_password, extensions.gen_salt('bf', 10)),
      updated_at = now()
  where email = lower(btrim(_email))
  returning id into v_user;
  if v_user is null then
    raise exception 'No user with that username';
  end if;

  if v_user <> v_caller then
    delete from auth.refresh_tokens where user_id = v_user::text;
    delete from auth.sessions where user_id = v_user;
  end if;
end;
$$;

revoke all on function public.admin_set_password(text, text) from public, anon;
grant execute on function public.admin_set_password(text, text) to authenticated;

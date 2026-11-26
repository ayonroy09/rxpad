-- Credentials generator + password-reset requests.
-- Admins create login users on the website (Credentials page); anyone can
-- request a password reset, admins review and fulfil requests. No service
-- role and no email provider: everything runs through admin RLS sessions.

create table public.password_reset_requests (
  id uuid primary key default gen_random_uuid(),
  request_email text not null,
  device_code text,
  message text,
  status text not null default 'pending' check (status in ('pending','done','dismissed')),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  handled_by uuid references auth.users(id) on delete set null
);

alter table public.password_reset_requests enable row level security;

create policy "Anyone can file a reset request"
  on public.password_reset_requests for insert
  to anon, authenticated with check (true);

create policy "Admins can review reset requests"
  on public.password_reset_requests for select
  to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "Admins can update reset requests"
  on public.password_reset_requests for update
  to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create index password_reset_requests_status_idx
  on public.password_reset_requests (status, created_at desc);

-- Admin-only RPC that does the two things the signed-in session cannot:
-- create a login user and set a password. SECURITY DEFINER, locked to admins.
create or replace function public.admin_create_user(
  _email text,
  _password text,
  _role public.app_role default 'doctor'
)
returns uuid
language plpgsql
security definer
set search_path = auth, public, extensions
as $$
declare
  v_caller uuid := auth.uid();
  v_user_id uuid;
  v_crypt text;
begin
  if v_caller is null or not public.has_role(v_caller, 'admin') then
    raise exception 'Admins only';
  end if;

  _email := lower(btrim(_email));
  if _email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Enter a valid email address';
  end if;
  if length(_password) < 8 then
    raise exception 'Password must be at least 8 characters';
  end if;

  select id into v_user_id from auth.users where email = _email;
  if v_user_id is not null then
    raise exception 'That username already exists';
  end if;

  v_crypt := extensions.crypt(_password, extensions.gen_salt('bf', 10));

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, confirmation_token, recovery_token,
    raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, last_sign_in_at
  ) values (
    '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
    _email, v_crypt, now(), '', '',
    '{"provider":"email","providers":["email"]}', '{"provider":"email","providers":["email"]}',
    now(), now(), null
  ) returning id into v_user_id;

  insert into auth.identities (
    id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(), v_user_id, 'email', 'email',
    jsonb_build_object('sub', v_user_id::text, 'email', _email, 'email_verified', true),
    now(), now(), now()
  );

  insert into public.user_roles (user_id, role) values (v_user_id, _role);

  return v_user_id;
end;
$$;

revoke all on function public.admin_create_user(text, text, public.app_role) from public, anon;
grant execute on function public.admin_create_user(text, text, public.app_role) to authenticated;

create or replace function public.admin_set_password(_email text, _new_password text)
returns void
language plpgsql
security definer
set search_path = auth, extensions
as $$
declare
  v_caller uuid := auth.uid();
  v_crypt text;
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
  where email = lower(btrim(_email));
  if not found then
    raise exception 'No user with that username';
  end if;
end;
$$;

revoke all on function public.admin_set_password(text, text) from public, anon;
grant execute on function public.admin_set_password(text, text) to authenticated;

-- Admin-only directory of login users (views run with the owner's rights, and
-- the WHERE clause re-checks the admin role on every read).
create or replace view public.admin_user_directory as
  select u.id as user_id, u.email, r.role, r.created_at as role_created_at,
         u.last_sign_in_at
  from auth.users u
  join public.user_roles r on r.user_id = u.id
  where public.has_role(auth.uid(), 'admin');

grant select on public.admin_user_directory to authenticated;

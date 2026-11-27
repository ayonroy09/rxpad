-- Supabase advisor: the old public.admin_user_directory view was SECURITY DEFINER
-- and exposed auth.users rows to anon/authenticated. Replace it with a
-- SECURITY DEFINER function that re-checks the admin role on every call and is
-- executable only by authenticated users.
drop view if exists public.admin_user_directory;

create or replace function public.admin_user_directory()
returns table (
  user_id uuid,
  email text,
  role public.app_role,
  role_created_at timestamptz,
  last_sign_in_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  select u.id as user_id,
         u.email::text as email,
         r.role,
         r.created_at as role_created_at,
         u.last_sign_in_at
  from auth.users u
  join public.user_roles r on r.user_id = u.id
  where public.has_role(auth.uid(), 'admin')
  order by r.created_at desc
$$;

revoke all on function public.admin_user_directory() from public, anon;
grant execute on function public.admin_user_directory() to authenticated;

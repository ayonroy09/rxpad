-- A master key governs every device, and a license can be deleted for good.
--
-- 1. `license_status` now answers with the row that actually governs the
--    caller. For an admin an active master key ("MASTER (any device)") wins
--    over a revoked device row. Before this, revoking the old keys left the
--    owner's own phone locked out even after a new master key was issued,
--    because the lookup only ever read the row for the device label.
--    A doctor (non-admin) still gets only their own device row, so revoking a
--    clinic phone keeps locking it.
-- 2. `admin_delete_license` removes a row permanently. Revoke switches a key
--    off and can be undone with Restore; delete cannot.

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
     or (l.device_code = 'MASTER (any device)'
         and public.has_role(auth.uid(), 'admin'))
  order by (l.revoked_at is null
            and (l.expires_on is null or l.expires_on >= current_date)) desc,
           (l.device_code = _device) desc,
           l.issued_at desc
  limit 1
$$;

revoke all on function public.license_status(text) from public, anon;
grant execute on function public.license_status(text) to authenticated;

create or replace function public.admin_delete_license(_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Admins only';
  end if;
  delete from public.licenses where id = _id;
  if not found then
    raise exception 'License not found';
  end if;
end;
$$;

revoke all on function public.admin_delete_license(uuid) from public, anon;
grant execute on function public.admin_delete_license(uuid) to authenticated;

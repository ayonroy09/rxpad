-- Admin Data Centre works with the signed-in admin session (RLS) instead of a
-- service-role key: issue shared-catalog writes and import-job updates to admins.
drop policy if exists "admins insert shared medicines" on public.medicine_catalog;
create policy "admins insert shared medicines" on public.medicine_catalog for insert
  to authenticated with check (owner_id is null and public.has_role(auth.uid(), 'admin'));

drop policy if exists "admins update shared medicines" on public.medicine_catalog;
create policy "admins update shared medicines" on public.medicine_catalog for update
  to authenticated using (owner_id is null and public.has_role(auth.uid(), 'admin'))
  with check (owner_id is null and public.has_role(auth.uid(), 'admin'));

drop policy if exists "admins manage directory" on public.provider_directory;
create policy "admins insert directory" on public.provider_directory for insert
  to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "admins update directory" on public.provider_directory for update
  to authenticated using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "admins update import jobs" on public.import_jobs;
create policy "admins update import jobs" on public.import_jobs for update
  to authenticated using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

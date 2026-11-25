alter table public.provider_directory
  add column if not exists chamber_en text not null default '',
  add column if not exists visit_time_en text not null default '',
  add column if not exists doctor_names text[] not null default '{}';
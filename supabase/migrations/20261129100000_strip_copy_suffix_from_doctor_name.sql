-- Repair: "Duplicate profile" used to write " (copy)" into the doctor's own
-- name_en, and the pad prints that field, so the suffix reached paper. The label
-- now lives in doctor_profile_templates.display_name only, which this leaves
-- alone so two profiles stay distinguishable in the switcher.
UPDATE public.doctor_profiles
SET name_en = regexp_replace(name_en, '\s*\(copy\)\s*$', '', 'i')
WHERE name_en ~* '\(copy\)\s*$';

UPDATE public.doctor_profile_templates
SET data = jsonb_set(
  data,
  '{name_en}',
  to_jsonb(regexp_replace(data ->> 'name_en', '\s*\(copy\)\s*$', '', 'i'))
)
WHERE data ->> 'name_en' ~* '\(copy\)\s*$';

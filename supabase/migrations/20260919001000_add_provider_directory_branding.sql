-- Searchable, provenance-aware directory for doctor and clinic onboarding.
-- Populate it only from sources whose reuse terms have been confirmed.
CREATE TABLE public.provider_directory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('doctor', 'clinic')),
  display_name_en TEXT NOT NULL,
  display_name_bn TEXT NOT NULL DEFAULT '',
  qualifications_en TEXT NOT NULL DEFAULT '',
  qualifications_bn TEXT NOT NULL DEFAULT '',
  specialty_en TEXT NOT NULL DEFAULT '',
  specialty_bn TEXT NOT NULL DEFAULT '',
  hospital_en TEXT NOT NULL DEFAULT '',
  hospital_bn TEXT NOT NULL DEFAULT '',
  bmdc_no TEXT,
  address_en TEXT NOT NULL DEFAULT '',
  address_bn TEXT NOT NULL DEFAULT '',
  mobile TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  logo_url TEXT,
  source_name TEXT NOT NULL,
  source_ref TEXT NOT NULL,
  source_record_id TEXT,
  verified_at TIMESTAMPTZ,
  data_updated_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT provider_directory_name_not_blank CHECK (length(btrim(display_name_en)) > 0),
  CONSTRAINT provider_directory_doctor_bmdc CHECK (entity_type <> 'doctor' OR bmdc_no IS NOT NULL)
);

GRANT SELECT ON public.provider_directory TO authenticated;
GRANT ALL ON public.provider_directory TO service_role;
ALTER TABLE public.provider_directory ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated directory search"
ON public.provider_directory FOR SELECT
TO authenticated
USING (true);

CREATE INDEX provider_directory_name_en_prefix_idx
ON public.provider_directory (entity_type, lower(display_name_en) text_pattern_ops)
WHERE is_active;

CREATE INDEX provider_directory_name_bn_prefix_idx
ON public.provider_directory (entity_type, lower(display_name_bn) text_pattern_ops)
WHERE is_active;

CREATE INDEX provider_directory_bmdc_prefix_idx
ON public.provider_directory (lower(bmdc_no) text_pattern_ops)
WHERE is_active AND bmdc_no IS NOT NULL;

CREATE UNIQUE INDEX provider_directory_source_record_idx
ON public.provider_directory (source_name, source_record_id)
WHERE source_record_id IS NOT NULL;

CREATE TRIGGER provider_directory_touch
BEFORE UPDATE ON public.provider_directory
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.doctor_profiles
  ADD COLUMN IF NOT EXISTS clinic_name_en TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS clinic_address_en TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS clinic_email TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS clinic_website TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS appointment_phone TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS footer_note_bn TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS brand_color TEXT NOT NULL DEFAULT '#315E7A',
  ADD COLUMN IF NOT EXISTS directory_profile_id UUID REFERENCES public.provider_directory(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS profile_source_name TEXT,
  ADD COLUMN IF NOT EXISTS profile_source_ref TEXT,
  ADD COLUMN IF NOT EXISTS profile_verified_at TIMESTAMPTZ;

ALTER TABLE public.doctor_profiles
  ADD CONSTRAINT doctor_profiles_brand_color_hex
  CHECK (brand_color ~ '^#[0-9A-Fa-f]{6}$');

-- A new account must configure/import its own identity. Keeping a real doctor
-- as the schema default could let another account print under that identity.
ALTER TABLE public.doctor_profiles
  ALTER COLUMN name_en SET DEFAULT '',
  ALTER COLUMN name_bn SET DEFAULT '',
  ALTER COLUMN degrees_en SET DEFAULT '',
  ALTER COLUMN degrees_bn SET DEFAULT '',
  ALTER COLUMN specialty_en SET DEFAULT '',
  ALTER COLUMN specialty_bn SET DEFAULT '',
  ALTER COLUMN hospital_en SET DEFAULT '',
  ALTER COLUMN hospital_bn SET DEFAULT '',
  ALTER COLUMN bmdc_no SET DEFAULT '',
  ALTER COLUMN chamber_name_bn SET DEFAULT '',
  ALTER COLUMN chamber_address_bn SET DEFAULT '',
  ALTER COLUMN chamber_mobile SET DEFAULT '',
  ALTER COLUMN visit_time_bn SET DEFAULT '',
  ALTER COLUMN off_day_bn SET DEFAULT '';

-- Freeze the exact doctor/clinic branding used when a prescription is issued.
-- Without this snapshot, changing settings would rewrite the apparent identity
-- on every historical prescription.
ALTER TABLE public.prescriptions
  ADD COLUMN IF NOT EXISTS branding_snapshot JSONB;

UPDATE public.prescriptions AS prescription
SET branding_snapshot = to_jsonb(profile)
FROM public.doctor_profiles AS profile
WHERE prescription.user_id = profile.user_id
  AND prescription.branding_snapshot IS NULL;

-- Public logos are intentional: they appear on printable prescription pages.
-- Write access is isolated to a folder named with the authenticated user's ID.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'profile-assets',
  'profile-assets',
  true,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "users upload own profile assets"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'profile-assets'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "users update own profile assets"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'profile-assets'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'profile-assets'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "users delete own profile assets"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'profile-assets'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

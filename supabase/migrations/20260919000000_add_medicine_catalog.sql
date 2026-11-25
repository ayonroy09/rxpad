-- Versioned medicine master used by the prescription autocomplete.
--
-- Rows with owner_id IS NULL are shared provider records and should only be
-- loaded by a trusted service after the provider's reuse terms are confirmed.
-- Authenticated doctors may also maintain private rows tied to their account.
CREATE TABLE public.medicine_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  dgda_code TEXT,
  brand_name TEXT NOT NULL,
  generic_name TEXT NOT NULL DEFAULT '',
  strength TEXT NOT NULL DEFAULT '',
  dosage_form TEXT NOT NULL DEFAULT '',
  manufacturer TEXT NOT NULL DEFAULT '',
  registration_status TEXT NOT NULL DEFAULT 'active',
  is_active BOOLEAN NOT NULL DEFAULT true,
  source_name TEXT NOT NULL DEFAULT 'Custom import',
  source_ref TEXT,
  source_version TEXT,
  source_updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT medicine_catalog_brand_not_blank CHECK (length(btrim(brand_name)) > 0)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.medicine_catalog TO authenticated;
GRANT ALL ON public.medicine_catalog TO service_role;

ALTER TABLE public.medicine_catalog ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read shared and own medicines"
ON public.medicine_catalog FOR SELECT
TO authenticated
USING (owner_id IS NULL OR owner_id = auth.uid());

CREATE POLICY "insert own medicines"
ON public.medicine_catalog FOR INSERT
TO authenticated
WITH CHECK (owner_id = auth.uid());

CREATE POLICY "update own medicines"
ON public.medicine_catalog FOR UPDATE
TO authenticated
USING (owner_id = auth.uid())
WITH CHECK (owner_id = auth.uid());

CREATE POLICY "delete own medicines"
ON public.medicine_catalog FOR DELETE
TO authenticated
USING (owner_id = auth.uid());

-- Prefix indexes keep normal brand/generic typing responsive without requiring
-- a third-party extension. The UI also caps results and waits for two letters.
CREATE INDEX medicine_catalog_brand_prefix_idx
ON public.medicine_catalog (lower(brand_name) text_pattern_ops)
WHERE is_active;

CREATE INDEX medicine_catalog_generic_prefix_idx
ON public.medicine_catalog (lower(generic_name) text_pattern_ops)
WHERE is_active;

CREATE INDEX medicine_catalog_manufacturer_prefix_idx
ON public.medicine_catalog (lower(manufacturer) text_pattern_ops)
WHERE is_active;

CREATE UNIQUE INDEX medicine_catalog_provider_code_idx
ON public.medicine_catalog (source_name, dgda_code)
WHERE owner_id IS NULL AND dgda_code IS NOT NULL;

CREATE TRIGGER medicine_catalog_touch
BEFORE UPDATE ON public.medicine_catalog
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

COMMENT ON TABLE public.medicine_catalog IS
'Licensed/provider medicine master plus each doctor''s private formulary. Prescription JSON stores a snapshot so catalog updates never rewrite old records.';

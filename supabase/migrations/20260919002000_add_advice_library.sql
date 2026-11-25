-- Scalable, reviewable advice library. Shared templates are visible only after
-- clinical review; each doctor can also maintain private templates.
CREATE TABLE public.advice_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  text_bn TEXT NOT NULL,
  text_en TEXT NOT NULL DEFAULT '',
  condition_tags TEXT[] NOT NULL DEFAULT '{}',
  risk_triggers TEXT[] NOT NULL DEFAULT '{}',
  context_sensitive BOOLEAN NOT NULL DEFAULT false,
  source_name TEXT,
  evidence_url TEXT,
  review_status TEXT NOT NULL DEFAULT 'draft' CHECK (review_status IN ('draft', 'reviewed', 'retired')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT advice_template_text_not_blank CHECK (length(btrim(text_bn)) > 0)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.advice_templates TO authenticated;
GRANT ALL ON public.advice_templates TO service_role;
ALTER TABLE public.advice_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read reviewed and own advice"
ON public.advice_templates FOR SELECT
TO authenticated
USING (
  (owner_id IS NULL AND review_status = 'reviewed')
  OR owner_id = auth.uid()
);

CREATE POLICY "insert own advice"
ON public.advice_templates FOR INSERT
TO authenticated
WITH CHECK (owner_id = auth.uid());

CREATE POLICY "update own advice"
ON public.advice_templates FOR UPDATE
TO authenticated
USING (owner_id = auth.uid())
WITH CHECK (owner_id = auth.uid());

CREATE POLICY "delete own advice"
ON public.advice_templates FOR DELETE
TO authenticated
USING (owner_id = auth.uid());

CREATE INDEX advice_templates_category_idx
ON public.advice_templates (category)
WHERE is_active;

CREATE INDEX advice_templates_text_prefix_idx
ON public.advice_templates (lower(text_bn) text_pattern_ops)
WHERE is_active;

CREATE TRIGGER advice_templates_touch
BEFORE UPDATE ON public.advice_templates
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

COMMENT ON TABLE public.advice_templates IS
'Clinician-selected patient instructions with source, version and review metadata. Templates must never be auto-added to a prescription.';

-- Multiple saved doctor+clinic profiles (admin feature): each user can keep
-- several templates and switch the active one. The legacy doctor_profiles row
-- stays the fallback single profile for non-admin users.
CREATE TABLE public.doctor_profile_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'Profile',
  is_active BOOLEAN NOT NULL DEFAULT false,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.doctor_profile_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY doctor_profile_templates_select
  ON public.doctor_profile_templates FOR SELECT
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY doctor_profile_templates_insert
  ON public.doctor_profile_templates FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY doctor_profile_templates_update
  ON public.doctor_profile_templates FOR UPDATE
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY doctor_profile_templates_delete
  ON public.doctor_profile_templates FOR DELETE
  USING (auth.uid() = user_id);

-- Only one active template per user.
CREATE UNIQUE INDEX doctor_profile_templates_one_active
  ON public.doctor_profile_templates (user_id) WHERE is_active;

CREATE INDEX doctor_profile_templates_user_idx
  ON public.doctor_profile_templates (user_id, created_at);

-- Keep updated_at fresh.
CREATE OR REPLACE FUNCTION public.touch_doctor_profile_template()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $$;

CREATE TRIGGER doctor_profile_templates_touch
  BEFORE UPDATE ON public.doctor_profile_templates
  FOR EACH ROW EXECUTE FUNCTION public.touch_doctor_profile_template();

-- Backfill: every existing single profile becomes an active template.
INSERT INTO public.doctor_profile_templates (user_id, display_name, is_active, data)
SELECT p.user_id,
       COALESCE(NULLIF(p.name_en, ''), 'Profile'),
       true,
       to_jsonb(p) - 'user_id' - 'updated_at'
FROM public.doctor_profiles p;

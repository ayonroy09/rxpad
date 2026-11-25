CREATE TABLE public.licenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_code text NOT NULL,
  plan text NOT NULL DEFAULT 'clinic',
  expires_on date,
  note text NOT NULL DEFAULT '',
  license_key text NOT NULL,
  issued_by uuid,
  issued_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.licenses TO authenticated;
GRANT ALL ON public.licenses TO service_role;
ALTER TABLE public.licenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read licenses" ON public.licenses FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));
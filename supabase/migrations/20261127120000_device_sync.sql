-- Device ↔ website sync (see src/lib/sync.ts and docs/SYNC.md).
-- Prescriptions exist already; they gain a device-stable key, tombstones and the
-- originating device's exact record so round-trips lose nothing.

ALTER TABLE public.prescriptions ADD COLUMN IF NOT EXISTS client_id text;
ALTER TABLE public.prescriptions ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.prescriptions ADD COLUMN IF NOT EXISTS client_payload jsonb;

-- Rows created on the website get client_id = id, so every row has one stable key.
CREATE OR REPLACE FUNCTION public.set_client_id()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.client_id IS NULL THEN NEW.client_id := NEW.id::text; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS prescriptions_set_client_id ON public.prescriptions;
CREATE TRIGGER prescriptions_set_client_id BEFORE INSERT ON public.prescriptions
FOR EACH ROW EXECUTE FUNCTION public.set_client_id();

UPDATE public.prescriptions SET client_id = id::text WHERE client_id IS NULL;
ALTER TABLE public.prescriptions ALTER COLUMN client_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS prescriptions_user_client_id_key
  ON public.prescriptions (user_id, client_id);
CREATE INDEX IF NOT EXISTS prescriptions_user_updated_idx
  ON public.prescriptions (user_id, updated_at);

-- Patients: what the offline app stores next to prescriptions.
CREATE TABLE IF NOT EXISTS public.patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  name TEXT NOT NULL,
  age TEXT,
  sex TEXT,
  mobile TEXT,
  address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.patients TO authenticated;
GRANT ALL ON public.patients TO service_role;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own patients" ON public.patients;
CREATE POLICY "own patients" ON public.patients FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE UNIQUE INDEX IF NOT EXISTS patients_user_client_id_key
  ON public.patients (user_id, client_id);

DROP TRIGGER IF EXISTS patients_touch ON public.patients;
CREATE TRIGGER patients_touch BEFORE UPDATE ON public.patients
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

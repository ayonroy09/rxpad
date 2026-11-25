ALTER TABLE public.prescriptions ADD COLUMN IF NOT EXISTS patient_id text;
CREATE INDEX IF NOT EXISTS prescriptions_patient_id_idx ON public.prescriptions(patient_id);
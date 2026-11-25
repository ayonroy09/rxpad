
-- Doctor profile (header settings)
CREATE TABLE public.doctor_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name_en TEXT NOT NULL DEFAULT 'Dr. A.K.M. Shameem Ajad (Rokon)',
  name_bn TEXT NOT NULL DEFAULT 'ডাঃ এ.কে.এম. শামীম আজাদ (রোকন)',
  degrees_en TEXT NOT NULL DEFAULT 'MBBS, BCS (Health), MD (Internal Medicine) - BSMMU' || E'\n' || 'CCD (BIRDEM), PGT (Cardiology)',
  degrees_bn TEXT NOT NULL DEFAULT 'এমবিবিএস, বিসিএস (স্বাস্থ্য), এমডি (ইন্টারনাল মেডিসিন) - বিএসএমএমইউ' || E'\n' || 'সিসিডি (বারডেম), পিজিটি (হৃদরোগ)',
  specialty_en TEXT NOT NULL DEFAULT 'Medicine and Diabetes Specialist',
  specialty_bn TEXT NOT NULL DEFAULT 'মেডিসিন ও ডায়াবেটিস বিশেষজ্ঞ',
  hospital_en TEXT NOT NULL DEFAULT 'Rangpur Medical College Hospital, Rangpur',
  hospital_bn TEXT NOT NULL DEFAULT 'রংপুর মেডিকেল কলেজ হাসপাতাল, রংপুর',
  bmdc_no TEXT NOT NULL DEFAULT 'A-48464',
  chamber_name_bn TEXT NOT NULL DEFAULT 'ক্রিসেন্ট ডায়াগনস্টিক সেন্টার',
  chamber_address_bn TEXT NOT NULL DEFAULT 'পান্থপথ, ঢাকা',
  chamber_mobile TEXT NOT NULL DEFAULT '01841995270',
  visit_time_bn TEXT NOT NULL DEFAULT 'বিকাল ৪টা — রাত ১০টা',
  off_day_bn TEXT NOT NULL DEFAULT 'শুক্রবার বন্ধ',
  followup_text_bn TEXT NOT NULL DEFAULT 'দিন পর ব্যবস্থাপত্র সহ দেখা করবেন',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.doctor_profiles TO authenticated;
GRANT ALL ON public.doctor_profiles TO service_role;
ALTER TABLE public.doctor_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile" ON public.doctor_profiles FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Auto-create doctor profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_doctor()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.doctor_profiles (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created_doctor
AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_doctor();

-- Prescriptions
CREATE TABLE public.prescriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  patient_name TEXT NOT NULL,
  age TEXT,
  sex TEXT,
  mobile TEXT,
  weight TEXT,
  visit_date DATE NOT NULL DEFAULT CURRENT_DATE,
  cc TEXT,
  oe_notes TEXT,
  bp TEXT,
  pulse TEXT,
  temp TEXT,
  inv TEXT,
  medicines JSONB NOT NULL DEFAULT '[]'::jsonb,
  advice TEXT,
  followup_days TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.prescriptions TO authenticated;
GRANT ALL ON public.prescriptions TO service_role;
ALTER TABLE public.prescriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own rx" ON public.prescriptions FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX prescriptions_user_created_idx ON public.prescriptions (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;
CREATE TRIGGER prescriptions_touch BEFORE UPDATE ON public.prescriptions
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER doctor_profiles_touch BEFORE UPDATE ON public.doctor_profiles
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

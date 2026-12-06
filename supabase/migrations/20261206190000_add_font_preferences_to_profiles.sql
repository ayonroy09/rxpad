ALTER TABLE public.doctor_profiles
  ADD COLUMN IF NOT EXISTS bn_font text NOT NULL DEFAULT 'solaiman-lipi',
  ADD COLUMN IF NOT EXISTS en_font text NOT NULL DEFAULT 'georgia';

UPDATE public.doctor_profile_templates
SET data = data || jsonb_build_object(
  'bn_font', coalesce(NULLIF(data ->> 'bn_font', ''), 'solaiman-lipi'),
  'en_font', coalesce(NULLIF(data ->> 'en_font', ''), 'georgia')
)
WHERE NOT (data ? 'bn_font' AND data ? 'en_font');

CREATE OR REPLACE FUNCTION public.activate_profile_template(_template_id uuid)
 RETURNS public.doctor_profile_templates
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_tpl public.doctor_profile_templates;
  v_dir_id uuid;
  v_raw_dir text;
  v_data jsonb;
  v_mode text;
  v_design text;
  v_show_gen boolean;
  v_bn_font text;
  v_en_font text;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Sign in first';
  END IF;

  SELECT * INTO v_tpl
  FROM public.doctor_profile_templates
  WHERE id = _template_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile template not found';
  END IF;

  IF v_tpl.user_id <> v_caller AND NOT public.has_role(v_caller, 'admin') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  UPDATE public.doctor_profile_templates
  SET is_active = false
  WHERE user_id = v_tpl.user_id
    AND is_active = true
    AND id <> _template_id;

  UPDATE public.doctor_profile_templates
  SET is_active = true
  WHERE id = _template_id
  RETURNING * INTO v_tpl;

  v_data := coalesce(v_tpl.data, '{}'::jsonb);
  v_raw_dir := v_data ->> 'directory_profile_id';

  IF v_raw_dir ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT pd.id INTO v_dir_id
    FROM public.provider_directory pd
    WHERE pd.id = v_raw_dir::uuid;
  END IF;

  v_mode := CASE WHEN (v_data ->> 'practice_mode') IN ('clinic', 'personal')
    THEN v_data ->> 'practice_mode' ELSE 'clinic' END;
  v_design := CASE WHEN (v_data ->> 'pad_design') IN ('classic', 'bilingual-badge', 'clean-split', 'modern-banner', 'clinical-table')
    THEN v_data ->> 'pad_design' ELSE 'classic' END;
  v_show_gen := coalesce((v_data ->> 'show_generic_manufacturer')::boolean, true);
  v_bn_font := coalesce(NULLIF(v_data ->> 'bn_font', ''), 'solaiman-lipi');
  v_en_font := coalesce(NULLIF(v_data ->> 'en_font', ''), 'georgia');

  INSERT INTO public.doctor_profiles (
    user_id,
    practice_mode, pad_design, doctor_description_en, doctor_description_bn, show_generic_manufacturer,
    bn_font, en_font,
    name_en, name_bn, degrees_en, degrees_bn, specialty_en, specialty_bn,
    hospital_en, hospital_bn, bmdc_no, chamber_name_bn, chamber_address_bn,
    chamber_mobile, visit_time_bn, off_day_bn, followup_text_bn,
    watermark, watermark_url, logo_url, brand_color,
    clinic_name_en, clinic_address_en, clinic_email, clinic_website,
    appointment_phone, footer_note_bn, clinic_tagline_en, clinic_tagline_bn,
    show_doctor_in_footer, chamber2_name_bn, chamber2_address_bn,
    chamber2_mobile, chamber2_visit_time_bn,
    directory_profile_id, profile_source_name, profile_source_ref, profile_verified_at
  )
  VALUES (
    v_tpl.user_id,
    v_mode,
    v_design,
    coalesce(v_data ->> 'doctor_description_en', ''),
    coalesce(v_data ->> 'doctor_description_bn', ''),
    v_show_gen,
    v_bn_font,
    v_en_font,
    coalesce(v_data ->> 'name_en', ''),
    coalesce(v_data ->> 'name_bn', ''),
    coalesce(v_data ->> 'degrees_en', ''),
    coalesce(v_data ->> 'degrees_bn', ''),
    coalesce(v_data ->> 'specialty_en', ''),
    coalesce(v_data ->> 'specialty_bn', ''),
    coalesce(v_data ->> 'hospital_en', ''),
    coalesce(v_data ->> 'hospital_bn', ''),
    coalesce(v_data ->> 'bmdc_no', ''),
    coalesce(v_data ->> 'chamber_name_bn', ''),
    coalesce(v_data ->> 'chamber_address_bn', ''),
    coalesce(v_data ->> 'chamber_mobile', ''),
    coalesce(v_data ->> 'visit_time_bn', ''),
    coalesce(v_data ->> 'off_day_bn', ''),
    coalesce(NULLIF(v_data ->> 'followup_text_bn', ''), 'দিন পর ব্যবস্থাপত্র সহ দেখা করবেন'),
    coalesce(NULLIF(v_data ->> 'watermark', ''), 'none'),
    NULLIF(v_data ->> 'watermark_url', ''),
    NULLIF(v_data ->> 'logo_url', ''),
    CASE WHEN (v_data ->> 'brand_color') ~ '^#[0-9A-Fa-f]{6}$' THEN v_data ->> 'brand_color' ELSE '#315E7A' END,
    coalesce(v_data ->> 'clinic_name_en', ''),
    coalesce(v_data ->> 'clinic_address_en', ''),
    coalesce(v_data ->> 'clinic_email', ''),
    coalesce(v_data ->> 'clinic_website', ''),
    coalesce(v_data ->> 'appointment_phone', ''),
    coalesce(v_data ->> 'footer_note_bn', ''),
    coalesce(v_data ->> 'clinic_tagline_en', ''),
    coalesce(v_data ->> 'clinic_tagline_bn', ''),
    coalesce((v_data ->> 'show_doctor_in_footer')::boolean, false),
    coalesce(v_data ->> 'chamber2_name_bn', ''),
    coalesce(v_data ->> 'chamber2_address_bn', ''),
    coalesce(v_data ->> 'chamber2_mobile', ''),
    coalesce(v_data ->> 'chamber2_visit_time_bn', ''),
    v_dir_id,
    NULLIF(v_data ->> 'profile_source_name', ''),
    NULLIF(v_data ->> 'profile_source_ref', ''),
    NULLIF(v_data ->> 'profile_verified_at', '')::timestamptz
  )
  ON CONFLICT (user_id) DO UPDATE SET
    practice_mode = EXCLUDED.practice_mode,
    pad_design = EXCLUDED.pad_design,
    doctor_description_en = EXCLUDED.doctor_description_en,
    doctor_description_bn = EXCLUDED.doctor_description_bn,
    show_generic_manufacturer = EXCLUDED.show_generic_manufacturer,
    bn_font = EXCLUDED.bn_font,
    en_font = EXCLUDED.en_font,
    name_en = EXCLUDED.name_en,
    name_bn = EXCLUDED.name_bn,
    degrees_en = EXCLUDED.degrees_en,
    degrees_bn = EXCLUDED.degrees_bn,
    specialty_en = EXCLUDED.specialty_en,
    specialty_bn = EXCLUDED.specialty_bn,
    hospital_en = EXCLUDED.hospital_en,
    hospital_bn = EXCLUDED.hospital_bn,
    bmdc_no = EXCLUDED.bmdc_no,
    chamber_name_bn = EXCLUDED.chamber_name_bn,
    chamber_address_bn = EXCLUDED.chamber_address_bn,
    chamber_mobile = EXCLUDED.chamber_mobile,
    visit_time_bn = EXCLUDED.visit_time_bn,
    off_day_bn = EXCLUDED.off_day_bn,
    followup_text_bn = EXCLUDED.followup_text_bn,
    watermark = EXCLUDED.watermark,
    watermark_url = EXCLUDED.watermark_url,
    logo_url = EXCLUDED.logo_url,
    brand_color = EXCLUDED.brand_color,
    clinic_name_en = EXCLUDED.clinic_name_en,
    clinic_address_en = EXCLUDED.clinic_address_en,
    clinic_email = EXCLUDED.clinic_email,
    clinic_website = EXCLUDED.clinic_website,
    appointment_phone = EXCLUDED.appointment_phone,
    footer_note_bn = EXCLUDED.footer_note_bn,
    clinic_tagline_en = EXCLUDED.clinic_tagline_en,
    clinic_tagline_bn = EXCLUDED.clinic_tagline_bn,
    show_doctor_in_footer = EXCLUDED.show_doctor_in_footer,
    chamber2_name_bn = EXCLUDED.chamber2_name_bn,
    chamber2_address_bn = EXCLUDED.chamber2_address_bn,
    chamber2_mobile = EXCLUDED.chamber2_mobile,
    chamber2_visit_time_bn = EXCLUDED.chamber2_visit_time_bn,
    directory_profile_id = EXCLUDED.directory_profile_id,
    profile_source_name = EXCLUDED.profile_source_name,
    profile_source_ref = EXCLUDED.profile_source_ref,
    profile_verified_at = EXCLUDED.profile_verified_at,
    updated_at = now();

  RETURN v_tpl;
END;
$function$;

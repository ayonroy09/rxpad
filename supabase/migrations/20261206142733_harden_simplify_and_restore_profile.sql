-- Security & reliability hardening + restore active template sync RPC
CREATE SCHEMA IF NOT EXISTS extensions;
ALTER EXTENSION pg_trgm SET SCHEMA extensions;

REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

ALTER FUNCTION public.touch_updated_at() SET search_path = '';
ALTER FUNCTION public.set_client_id() SET search_path = '';
ALTER FUNCTION public.touch_doctor_profile_template() SET search_path = '';

ALTER POLICY "own profile" ON public.doctor_profiles TO authenticated;
ALTER POLICY "own rx" ON public.prescriptions TO authenticated;
ALTER POLICY "own patients" ON public.patients TO authenticated;

ALTER POLICY "doctor_profile_templates_select" ON public.doctor_profile_templates TO authenticated;
ALTER POLICY "doctor_profile_templates_insert" ON public.doctor_profile_templates TO authenticated;
ALTER POLICY "doctor_profile_templates_delete" ON public.doctor_profile_templates TO authenticated;
DROP POLICY IF EXISTS "doctor_profile_templates_update" ON public.doctor_profile_templates;
CREATE POLICY "doctor_profile_templates_update"
  ON public.doctor_profile_templates
  FOR UPDATE
  TO authenticated
  USING ((auth.uid() = user_id) OR has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK ((auth.uid() = user_id) OR has_role(auth.uid(), 'admin'::app_role));

CREATE OR REPLACE FUNCTION public.activate_profile_template(_template_id uuid)
 RETURNS doctor_profile_templates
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

  INSERT INTO public.doctor_profiles (
    user_id,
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

ALTER TABLE public.licenses
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

DROP POLICY IF EXISTS "users read own licenses" ON public.licenses;
CREATE POLICY "users read own licenses"
  ON public.licenses
  FOR SELECT
  TO authenticated
  USING ((user_id = auth.uid()) OR (issued_by = auth.uid()));

CREATE OR REPLACE FUNCTION public.claim_license(_device_code text, _license_key text, _plan text, _note text DEFAULT ''::text)
 RETURNS TABLE(license_key text, plan text, expires_on date, created boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_caller uuid := auth.uid();
  v_is_admin boolean;
  v_row public.licenses;
begin
  if v_caller is null then
    raise exception 'Sign in first';
  end if;

  if exists (select 1 from auth.users u where u.id = v_caller and u.banned_until > now()) then
    raise exception 'Account is disabled';
  end if;

  v_is_admin := public.has_role(v_caller, 'admin');

  if _plan not in ('clinic', 'admin') then
    raise exception 'Unknown plan';
  end if;
  if _device_code <> 'MASTER (any device)' and _device_code !~ '^RXBN-[0-9A-F]{4}-[0-9A-F]{4}$' then
    raise exception 'Invalid device code format';
  end if;
  if _license_key !~ '^[0-9A-Z-]{100,160}$' then
    raise exception 'Invalid license key';
  end if;
  if (_plan = 'admin' or _device_code = 'MASTER (any device)') and not v_is_admin then
    raise exception 'Only an admin can issue that license';
  end if;

  select * into v_row
  from public.licenses l
  where l.device_code = _device_code
  order by l.issued_at desc
  limit 1;

  if found then
    if v_row.revoked_at is not null then
      if not v_is_admin then
        raise exception 'This device license was revoked';
      end if;
      if _device_code <> 'MASTER (any device)' and not exists (
        select 1 from public.licenses m
        where m.device_code = 'MASTER (any device)'
          and m.revoked_at is null
          and (m.expires_on is null or m.expires_on >= current_date)
      ) then
        raise exception 'This device license was revoked';
      end if;
    elsif v_row.expires_on is null or v_row.expires_on >= current_date then
      if v_row.user_id is null then
        update public.licenses set user_id = v_caller where id = v_row.id;
      end if;
      return query select v_row.license_key, v_row.plan, v_row.expires_on, false;
      return;
    end if;
  end if;

  insert into public.licenses (device_code, plan, expires_on, note, license_key, issued_by, user_id)
  values (
    _device_code,
    _plan,
    null,
    left(coalesce(_note, ''), 200),
    _license_key,
    v_caller,
    v_caller
  )
  returning * into v_row;

  return query select v_row.license_key, v_row.plan, v_row.expires_on, true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.license_status(_device text)
 RETURNS TABLE(device_code text, plan text, expires_on date, issued_at timestamp with time zone, revoked_at timestamp with time zone, revoke_reason text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select l.device_code,
         l.plan,
         l.expires_on,
         l.issued_at,
         l.revoked_at,
         l.revoke_reason
  from public.licenses l
  where auth.uid() is not null
    and not exists (
      select 1 from auth.users u where u.id = auth.uid() and u.banned_until > now()
    )
    and (
      l.device_code = _device
      or (l.device_code = 'MASTER (any device)' and public.has_role(auth.uid(), 'admin'))
    )
  order by (l.revoked_at is null
            and (l.expires_on is null or l.expires_on >= current_date)) desc,
           (l.device_code = _device) desc,
           l.issued_at desc
  limit 1
$function$;

DROP POLICY IF EXISTS "Anyone can request password reset" ON public.password_reset_requests;

CREATE OR REPLACE FUNCTION public.submit_password_reset(_username text, _device_code text DEFAULT NULL::text, _message text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_email text;
  v_pending_count int;
BEGIN
  v_email := lower(btrim(coalesce(_username, '')));
  IF v_email = '' THEN
    RAISE EXCEPTION 'Type your username first';
  END IF;
  IF position('@' in v_email) = 0 THEN
    v_email := v_email || '@rx.local';
  END IF;
  IF length(v_email) > 120 OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'Enter a valid username or email';
  END IF;

  SELECT count(*) INTO v_pending_count
  FROM public.password_reset_requests
  WHERE request_email = v_email AND status = 'pending';

  IF v_pending_count >= 3 THEN
    RAISE EXCEPTION 'A reset request for this login is already pending';
  END IF;

  INSERT INTO public.password_reset_requests (request_email, device_code, message)
  VALUES (
    v_email,
    NULLIF(left(btrim(coalesce(_device_code, '')), 40), ''),
    NULLIF(left(btrim(coalesce(_message, '')), 500), '')
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.submit_password_reset(text, text, text) TO anon, authenticated;

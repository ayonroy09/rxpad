-- 1. Harden SECURITY DEFINER functions (empty search_path + GoTrue NULL-safe user creation + advisory lock in claim_license)

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.handle_new_doctor()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.doctor_profiles (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_user(
  _email text,
  _password text,
  _role public.app_role DEFAULT 'doctor'::public.app_role
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_user_id uuid;
  v_crypt text;
BEGIN
  IF v_caller IS NULL OR NOT public.has_role(v_caller, 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;

  _email := lower(btrim(_email));
  IF _email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'Enter a valid email address';
  END IF;
  IF length(_password) < 8 THEN
    RAISE EXCEPTION 'Password must be at least 8 characters';
  END IF;

  SELECT id INTO v_user_id FROM auth.users WHERE email = _email;
  IF v_user_id IS NOT NULL THEN
    RAISE EXCEPTION 'That username already exists';
  END IF;

  v_crypt := extensions.crypt(_password, extensions.gen_salt('bf', 10));

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, confirmation_token, recovery_token,
    email_change, email_change_token_new, email_change_token_current, email_change_confirm_status,
    phone_change, phone_change_token, reauthentication_token,
    is_sso_user, is_anonymous,
    raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, last_sign_in_at
  ) VALUES (
    '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
    _email, v_crypt,
    now(), '', '',
    '', '', '', 0,
    '', '', '',
    false, false,
    '{"provider":"email","providers":["email"]}', '{"provider":"email","providers":["email"]}',
    now(), now(), null
  )
  RETURNING id INTO v_user_id;

  INSERT INTO auth.identities (
    id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
  ) VALUES (
    gen_random_uuid(), v_user_id, 'email', 'email',
    jsonb_build_object('sub', v_user_id::text, 'email', _email, 'email_verified', true),
    now(), now(), now()
  );

  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_user_id, _role)
  ON CONFLICT DO NOTHING;

  RETURN v_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_password(_email text, _new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_user uuid;
BEGIN
  IF v_caller IS NULL OR NOT public.has_role(v_caller, 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  IF length(_new_password) < 8 THEN
    RAISE EXCEPTION 'Password must be at least 8 characters';
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(_new_password, extensions.gen_salt('bf', 10)),
      updated_at = now()
  WHERE email = lower(btrim(_email))
  RETURNING id INTO v_user;

  IF v_user IS NULL THEN
    RAISE EXCEPTION 'No user with that username';
  END IF;

  IF v_user <> v_caller THEN
    DELETE FROM auth.refresh_tokens WHERE user_id = v_user::text;
    DELETE FROM auth.sessions WHERE user_id = v_user;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_license(
  _device_code text,
  _license_key text,
  _plan text,
  _note text DEFAULT ''::text
)
RETURNS TABLE(license_key text, plan text, expires_on date, created boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_is_admin boolean;
  v_row public.licenses;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Sign in first';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_caller AND u.banned_until > now()) THEN
    RAISE EXCEPTION 'Account is disabled';
  END IF;

  v_is_admin := public.has_role(v_caller, 'admin');

  IF _plan NOT IN ('clinic', 'admin') THEN
    RAISE EXCEPTION 'Unknown plan';
  END IF;
  IF _device_code <> 'MASTER (any device)' AND _device_code !~ '^RXBN-[0-9A-F]{4}-[0-9A-F]{4}$' THEN
    RAISE EXCEPTION 'Invalid device code format';
  END IF;
  IF _license_key !~ '^[0-9A-Z-]{100,160}$' THEN
    RAISE EXCEPTION 'Invalid license key';
  END IF;
  IF (_plan = 'admin' OR _device_code = 'MASTER (any device)') AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Only an admin can issue that license';
  END IF;

  -- Prevent concurrent sign-ins from racing duplicate active license inserts for one device.
  PERFORM pg_advisory_xact_lock(hashtext(_device_code));

  SELECT * INTO v_row
  FROM public.licenses l
  WHERE l.device_code = _device_code
  ORDER BY l.issued_at DESC
  LIMIT 1;

  IF FOUND THEN
    IF v_row.revoked_at IS NOT NULL THEN
      IF NOT v_is_admin THEN
        RAISE EXCEPTION 'This device license was revoked';
      END IF;
      IF _device_code <> 'MASTER (any device)' AND NOT EXISTS (
        SELECT 1 FROM public.licenses m
        WHERE m.device_code = 'MASTER (any device)'
          AND m.revoked_at IS NULL
          AND (m.expires_on IS NULL OR m.expires_on >= current_date)
      ) THEN
        RAISE EXCEPTION 'This device license was revoked';
      END IF;
    ELSIF v_row.expires_on IS NULL OR v_row.expires_on >= current_date THEN
      IF v_row.user_id IS NULL THEN
        UPDATE public.licenses SET user_id = v_caller WHERE id = v_row.id;
      END IF;
      RETURN QUERY SELECT v_row.license_key, v_row.plan, v_row.expires_on, false;
      RETURN;
    END IF;
  END IF;

  INSERT INTO public.licenses (device_code, plan, expires_on, note, license_key, issued_by, user_id)
  VALUES (
    _device_code,
    _plan,
    null,
    left(coalesce(_note, ''), 200),
    _license_key,
    v_caller,
    v_caller
  )
  RETURNING * INTO v_row;

  RETURN QUERY SELECT v_row.license_key, v_row.plan, v_row.expires_on, true;
END;
$$;

-- 2. Backfill missing v4.0 fields into existing saved templates JSONB

UPDATE public.doctor_profile_templates t
SET data = jsonb_build_object(
  'practice_mode', 'clinic',
  'pad_design', 'classic',
  'doctor_description_en', '',
  'doctor_description_bn', '',
  'show_generic_manufacturer', true
) || coalesce(t.data, '{}'::jsonb)
WHERE NOT (
  coalesce(t.data, '{}'::jsonb) ? 'practice_mode'
  AND coalesce(t.data, '{}'::jsonb) ? 'pad_design'
  AND coalesce(t.data, '{}'::jsonb) ? 'doctor_description_en'
  AND coalesce(t.data, '{}'::jsonb) ? 'doctor_description_bn'
  AND coalesce(t.data, '{}'::jsonb) ? 'show_generic_manufacturer'
);

-- 3. Fix all 28 auth_rls_initplan warnings and consolidate all 3 multiple_permissive_policies

DROP POLICY IF EXISTS "read shared and own medicines" ON public.medicine_catalog;
CREATE POLICY "read shared and own medicines"
  ON public.medicine_catalog FOR SELECT TO authenticated
  USING (owner_id IS NULL OR owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "admins insert shared medicines" ON public.medicine_catalog;
DROP POLICY IF EXISTS "insert own medicines" ON public.medicine_catalog;
DROP POLICY IF EXISTS "insert own or admin shared medicines" ON public.medicine_catalog;
CREATE POLICY "insert own or admin shared medicines"
  ON public.medicine_catalog FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    OR (owner_id IS NULL AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  );

DROP POLICY IF EXISTS "admins update shared medicines" ON public.medicine_catalog;
DROP POLICY IF EXISTS "update own medicines" ON public.medicine_catalog;
DROP POLICY IF EXISTS "update own or admin shared medicines" ON public.medicine_catalog;
CREATE POLICY "update own or admin shared medicines"
  ON public.medicine_catalog FOR UPDATE TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR (owner_id IS NULL AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  )
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    OR (owner_id IS NULL AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  );

DROP POLICY IF EXISTS "delete own medicines" ON public.medicine_catalog;
CREATE POLICY "delete own medicines"
  ON public.medicine_catalog FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "read reviewed and own advice" ON public.advice_templates;
CREATE POLICY "read reviewed and own advice"
  ON public.advice_templates FOR SELECT TO authenticated
  USING ((owner_id IS NULL AND review_status = 'reviewed'::text) OR owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "insert own advice" ON public.advice_templates;
CREATE POLICY "insert own advice"
  ON public.advice_templates FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "update own advice" ON public.advice_templates;
CREATE POLICY "update own advice"
  ON public.advice_templates FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "delete own advice" ON public.advice_templates;
CREATE POLICY "delete own advice"
  ON public.advice_templates FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "read own roles" ON public.user_roles;
CREATE POLICY "read own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "admins read import jobs" ON public.import_jobs;
CREATE POLICY "admins read import jobs"
  ON public.import_jobs FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "admins update import jobs" ON public.import_jobs;
CREATE POLICY "admins update import jobs"
  ON public.import_jobs FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "admins read licenses" ON public.licenses;
DROP POLICY IF EXISTS "users read own licenses" ON public.licenses;
DROP POLICY IF EXISTS "read own or admin licenses" ON public.licenses;
CREATE POLICY "read own or admin licenses"
  ON public.licenses FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR issued_by = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );

DROP POLICY IF EXISTS "admins insert licenses" ON public.licenses;
CREATE POLICY "admins insert licenses"
  ON public.licenses FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "admins update licenses" ON public.licenses;
CREATE POLICY "admins update licenses"
  ON public.licenses FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "admins insert directory" ON public.provider_directory;
CREATE POLICY "admins insert directory"
  ON public.provider_directory FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "admins update directory" ON public.provider_directory;
CREATE POLICY "admins update directory"
  ON public.provider_directory FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "Admins can review reset requests" ON public.password_reset_requests;
CREATE POLICY "Admins can review reset requests"
  ON public.password_reset_requests FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "Admins can update reset requests" ON public.password_reset_requests;
CREATE POLICY "Admins can update reset requests"
  ON public.password_reset_requests FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "own profile" ON public.doctor_profiles;
CREATE POLICY "own profile"
  ON public.doctor_profiles FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "own rx" ON public.prescriptions;
CREATE POLICY "own rx"
  ON public.prescriptions FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "own patients" ON public.patients;
CREATE POLICY "own patients"
  ON public.patients FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS doctor_profile_templates_select ON public.doctor_profile_templates;
CREATE POLICY doctor_profile_templates_select
  ON public.doctor_profile_templates FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );

DROP POLICY IF EXISTS doctor_profile_templates_insert ON public.doctor_profile_templates;
CREATE POLICY doctor_profile_templates_insert
  ON public.doctor_profile_templates FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS doctor_profile_templates_update ON public.doctor_profile_templates;
CREATE POLICY doctor_profile_templates_update
  ON public.doctor_profile_templates FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );

DROP POLICY IF EXISTS doctor_profile_templates_delete ON public.doctor_profile_templates;
CREATE POLICY doctor_profile_templates_delete
  ON public.doctor_profile_templates FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- 4. Covering indexes for all 7 unindexed foreign keys

CREATE INDEX IF NOT EXISTS advice_templates_owner_id_idx
  ON public.advice_templates (owner_id);
CREATE INDEX IF NOT EXISTS doctor_profiles_directory_profile_id_idx
  ON public.doctor_profiles (directory_profile_id);
CREATE INDEX IF NOT EXISTS licenses_issued_by_idx
  ON public.licenses (issued_by);
CREATE INDEX IF NOT EXISTS licenses_revoked_by_idx
  ON public.licenses (revoked_by);
CREATE INDEX IF NOT EXISTS licenses_user_id_idx
  ON public.licenses (user_id);
CREATE INDEX IF NOT EXISTS medicine_catalog_owner_id_idx
  ON public.medicine_catalog (owner_id);
CREATE INDEX IF NOT EXISTS password_reset_requests_handled_by_idx
  ON public.password_reset_requests (handled_by);

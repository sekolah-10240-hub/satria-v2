-- Allow Super Admin to choose manual or automatic school-admin approval.
-- Run after admin-password-auth.sql.
BEGIN;

CREATE TABLE IF NOT EXISTS public.school_registration_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  require_approval boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.school_registration_settings(id, require_approval)
VALUES (true, true)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.school_registration_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.school_registration_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.school_registration_settings TO service_role;

CREATE OR REPLACE FUNCTION public.finalize_system_admin_request(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  request public.system_admin_requests%ROWTYPE;
  v_user uuid;
BEGIN
  SELECT * INTO request
  FROM public.system_admin_requests
  WHERE id = p_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Permohonan tidak ditemui.');
  END IF;
  IF request.status <> 'pending' THEN
    RETURN jsonb_build_object('error', 'Permohonan telah disemak.');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.system_admin_request_credentials WHERE request_id = p_id
  ) THEN
    RETURN jsonb_build_object(
      'error',
      'Permohonan lama tiada kata laluan. Minta pemohon hantar semula permohonan.'
    );
  END IF;

  INSERT INTO public.users(nama, no_kp, jawatan, telefon, emel, role, status, kategori, school_id)
  VALUES (
    request.nama,
    request.no_kp,
    request.jawatan,
    request.telefon,
    request.emel,
    'system_admin',
    'aktif',
    'guru',
    request.school_id
  )
  ON CONFLICT (no_kp) DO NOTHING
  RETURNING id INTO v_user;

  IF v_user IS NULL THEN
    RETURN jsonb_build_object('error', 'No. KP telah berdaftar.');
  END IF;

  INSERT INTO public.admin_credentials(user_id, password_hash)
  SELECT v_user, c.password_hash
  FROM public.system_admin_request_credentials c
  WHERE c.request_id = p_id;

  UPDATE public.schools
  SET status = 'active', updated_at = now()
  WHERE id = request.school_id;

  INSERT INTO public.settings(school_id, school_name)
  SELECT s.id, s.name
  FROM public.schools s
  WHERE s.id = request.school_id
    AND NOT EXISTS (
      SELECT 1 FROM public.settings x WHERE x.school_id = s.id
    );

  UPDATE public.system_admin_requests
  SET status = 'approved',
      reviewed_at = now(),
      reviewed_by = NULL,
      review_note = '',
      created_user_id = v_user
  WHERE id = p_id;

  DELETE FROM public.system_admin_request_credentials
  WHERE request_id = p_id;

  RETURN jsonb_build_object(
    'id', p_id,
    'school_id', request.school_id,
    'status', 'approved',
    'user_id', v_user
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_system_admin_request(p_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp, extensions
AS $$
DECLARE
  v_school_id uuid;
  v_request_id uuid;
  v_name text;
  v_normalized text;
  v_password text;
  v_require_approval boolean;
  v_result jsonb;
BEGIN
  v_name := trim(coalesce(p_data->>'school_name', ''));
  v_normalized := lower(regexp_replace(v_name, '\s+', ' ', 'g'));
  v_password := coalesce(p_data->>'password', '');
  IF v_name = '' OR length(v_name) > 255 OR (p_data->>'no_kp') !~ '^[0-9]{12}$'
    OR trim(coalesce(p_data->>'nama', '')) = ''
    OR length(v_password) < 12 OR length(v_password) > 1024 THEN
    RAISE EXCEPTION 'Maklumat permohonan atau kata laluan tidak sah';
  END IF;
  IF EXISTS (SELECT 1 FROM public.users WHERE no_kp = p_data->>'no_kp') THEN
    RETURN jsonb_build_object('duplicate', true);
  END IF;

  SELECT require_approval INTO v_require_approval
  FROM public.school_registration_settings
  WHERE id = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tetapan kelulusan pendaftaran sekolah belum dikonfigurasi';
  END IF;

  SELECT r.id, r.school_id INTO v_request_id, v_school_id
  FROM public.system_admin_requests r
  JOIN public.schools s ON s.id = r.school_id
  WHERE r.no_kp = p_data->>'no_kp'
    AND r.status = 'pending'
    AND s.status = 'pending'
    AND (
      s.normalized_name = v_normalized
      OR (
        nullif(trim(p_data->>'registration_no'), '') IS NOT NULL
        AND s.registration_no = trim(p_data->>'registration_no')
      )
    )
  ORDER BY r.created_at
  LIMIT 1
  FOR UPDATE OF r;

  IF v_request_id IS NOT NULL THEN
    INSERT INTO public.system_admin_request_credentials(request_id, password_hash)
    VALUES (v_request_id, crypt(v_password, gen_salt('bf', 12)))
    ON CONFLICT (request_id) DO UPDATE
      SET password_hash = excluded.password_hash, created_at = now();

    IF NOT v_require_approval THEN
      v_result := public.finalize_system_admin_request(v_request_id);
      RETURN v_result || jsonb_build_object('updated_existing_request', true);
    END IF;
    RETURN jsonb_build_object(
      'school_id', v_school_id,
      'status', 'pending',
      'updated_existing_request', true
    );
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.schools
    WHERE normalized_name = v_normalized
      OR (
        nullif(trim(p_data->>'registration_no'), '') IS NOT NULL
        AND registration_no = trim(p_data->>'registration_no')
      )
  ) THEN
    RETURN jsonb_build_object('duplicate', true);
  END IF;

  INSERT INTO public.schools(name, normalized_name, registration_no, status)
  VALUES (
    v_name,
    v_normalized,
    nullif(trim(p_data->>'registration_no'), ''),
    'pending'
  )
  RETURNING id INTO v_school_id;

  INSERT INTO public.system_admin_requests(school_id, nama, no_kp, jawatan, telefon, emel)
  VALUES (
    v_school_id,
    trim(p_data->>'nama'),
    p_data->>'no_kp',
    nullif(trim(p_data->>'jawatan'), ''),
    nullif(trim(p_data->>'telefon'), ''),
    nullif(trim(p_data->>'emel'), '')
  )
  RETURNING id INTO v_request_id;

  INSERT INTO public.system_admin_request_credentials(request_id, password_hash)
  VALUES (v_request_id, crypt(v_password, gen_salt('bf', 12)));

  IF NOT v_require_approval THEN
    RETURN public.finalize_system_admin_request(v_request_id);
  END IF;

  RETURN jsonb_build_object('school_id', v_school_id, 'status', 'pending');
END;
$$;

CREATE OR REPLACE FUNCTION public.review_system_admin_request(
  p_id uuid,
  p_admin uuid,
  p_decision text,
  p_note text,
  p_session_token text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  request public.system_admin_requests%ROWTYPE;
  v_result jsonb;
BEGIN
  IF p_session_token IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.sessions s
    JOIN public.users u ON u.id = s.user_id
    WHERE s.token = p_session_token
      AND s.user_id = p_admin
      AND s.expires_at > now()
      AND u.role = 'super_admin'
      AND u.status = 'aktif'
  ) THEN
    RAISE EXCEPTION 'Sesi Super Admin sah diperlukan';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected')
    OR length(coalesce(p_note, '')) > 1000
    OR (p_decision = 'rejected' AND length(trim(coalesce(p_note, ''))) = 0) THEN
    RAISE EXCEPTION 'Keputusan tidak sah';
  END IF;

  SELECT * INTO request
  FROM public.system_admin_requests
  WHERE id = p_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Permohonan tidak ditemui.');
  END IF;
  IF request.status <> 'pending' THEN
    RETURN jsonb_build_object('error', 'Permohonan telah disemak.');
  END IF;

  IF p_decision = 'approved' THEN
    v_result := public.finalize_system_admin_request(p_id);
    IF v_result ? 'error' THEN
      RETURN v_result;
    END IF;
    UPDATE public.system_admin_requests
    SET reviewed_by = p_admin, review_note = coalesce(p_note, '')
    WHERE id = p_id;
    RETURN v_result;
  END IF;

  UPDATE public.schools
  SET status = 'rejected', updated_at = now()
  WHERE id = request.school_id;
  UPDATE public.system_admin_requests
  SET status = 'rejected',
      reviewed_at = now(),
      reviewed_by = p_admin,
      review_note = coalesce(p_note, '')
  WHERE id = p_id;
  DELETE FROM public.system_admin_request_credentials
  WHERE request_id = p_id;

  RETURN jsonb_build_object('id', p_id, 'status', 'rejected', 'user_id', null);
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_system_admin_request(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_system_admin_request(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.review_system_admin_request(uuid, uuid, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_system_admin_request(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.submit_system_admin_request(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.review_system_admin_request(uuid, uuid, text, text, text)
  TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;

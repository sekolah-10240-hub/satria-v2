-- Restore the five-argument school approval RPC expected by the admin API.
-- Requires the multi-school schema and admin-password-auth tables.
-- Safe to re-run; this does not delete application data or the legacy overload.
BEGIN;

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
  v_user uuid;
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
    IF NOT EXISTS (
      SELECT 1
      FROM public.system_admin_request_credentials
      WHERE request_id = request.id
    ) THEN
      RETURN jsonb_build_object(
        'error',
        'Permohonan lama tiada kata laluan. Minta pemohon daftar semula.'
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
    WHERE c.request_id = request.id;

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
  ELSE
    UPDATE public.schools
    SET status = 'rejected', updated_at = now()
    WHERE id = request.school_id;
  END IF;

  UPDATE public.system_admin_requests
  SET status = p_decision,
      reviewed_at = now(),
      reviewed_by = p_admin,
      review_note = coalesce(p_note, ''),
      created_user_id = v_user
  WHERE id = p_id;

  DELETE FROM public.system_admin_request_credentials
  WHERE request_id = p_id;

  RETURN jsonb_build_object('id', p_id, 'status', p_decision, 'user_id', v_user);
END;
$$;

REVOKE ALL ON FUNCTION public.review_system_admin_request(uuid, uuid, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_system_admin_request(uuid, uuid, text, text, text)
  TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;

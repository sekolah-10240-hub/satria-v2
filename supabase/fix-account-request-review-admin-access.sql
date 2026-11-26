-- Repair account-request approvals for System Admins on installations where
-- the original account-requests.sql function is still active.
BEGIN;

CREATE OR REPLACE FUNCTION public.review_account_request(
  p_id uuid,
  p_admin uuid,
  p_decision text,
  p_note text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  request public.account_requests%ROWTYPE;
  reviewer public.users%ROWTYPE;
  new_user uuid;
BEGIN
  SELECT * INTO reviewer
  FROM public.users
  WHERE id = p_admin
    AND status = 'aktif'
    AND (
      role IN ('admin', 'system_admin', 'super_admin')
      OR (
        role <> 'admin_school'
        AND COALESCE(school_admin_access, false) = true
      )
    );
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Admin required';
  END IF;

  IF p_decision IS NULL
    OR p_decision NOT IN ('approved', 'rejected')
    OR length(coalesce(p_note, '')) > 1000
    OR (p_decision = 'rejected' AND length(trim(coalesce(p_note, ''))) = 0) THEN
    RAISE EXCEPTION 'Invalid decision';
  END IF;

  SELECT * INTO request
  FROM public.account_requests
  WHERE id = p_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Permohonan tidak ditemui.');
  END IF;
  IF reviewer.role <> 'super_admin'
    AND request.school_id IS DISTINCT FROM reviewer.school_id THEN
    RAISE EXCEPTION 'Permohonan ini bukan daripada sekolah pentadbir.';
  END IF;
  IF request.status <> 'pending' THEN
    RETURN jsonb_build_object('error', 'Permohonan ini sudah disemak. Muat semula senarai.');
  END IF;

  IF p_decision = 'approved' THEN
    INSERT INTO public.users (nama, no_kp, jawatan, telefon, emel, role, status, kategori, school_id)
    VALUES (request.nama, request.no_kp, request.jawatan, request.telefon, request.emel, 'guru', 'aktif', 'guru', request.school_id)
    ON CONFLICT (no_kp) DO NOTHING
    RETURNING id INTO new_user;

    IF new_user IS NULL THEN
      RETURN jsonb_build_object(
        'error',
        'No. KP sudah mempunyai akaun. Semak pengguna sedia ada; akaun tersebut tidak diubah.'
      );
    END IF;
  END IF;

  UPDATE public.account_requests
  SET status = p_decision,
      reviewed_at = now(),
      reviewed_by = p_admin,
      review_note = coalesce(p_note, ''),
      created_user_id = new_user
  WHERE id = p_id;

  RETURN jsonb_build_object('id', p_id, 'status', p_decision, 'user_id', new_user);
END;
$$;

REVOKE ALL ON FUNCTION public.review_account_request(uuid, uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_account_request(uuid, uuid, text, text)
  TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;

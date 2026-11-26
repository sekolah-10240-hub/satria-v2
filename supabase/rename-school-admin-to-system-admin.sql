BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS school_admin_access BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;

UPDATE public.users
SET role = 'system_admin',
    updated_at = NOW()
WHERE role = 'school_admin';

ALTER TABLE public.users ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin', 'admin_school', 'guru', 'system_admin', 'super_admin'));

CREATE OR REPLACE FUNCTION public.appoint_system_admin(
  p_user_id UUID,
  p_school_id UUID,
  p_enforce_limit BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  active_admin_count INTEGER;
  appointed_user RECORD;
BEGIN
  IF p_user_id IS NULL OR p_school_id IS NULL THEN
    RETURN jsonb_build_object('reason', 'user_not_eligible');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_school_id::text));

  IF p_enforce_limit THEN
    SELECT count(*) INTO active_admin_count
    FROM public.users
    WHERE school_id = p_school_id
      AND id <> p_user_id
      AND (
        role IN ('system_admin', 'admin_school')
        OR COALESCE(school_admin_access, false) = true
      )
      AND status = 'aktif';

    IF active_admin_count >= 3 THEN
      RETURN jsonb_build_object('reason', 'limit_reached');
    END IF;
  END IF;

  UPDATE public.users
  SET role = 'system_admin',
      school_admin_access = true,
      updated_at = NOW()
  WHERE id = p_user_id
    AND school_id = p_school_id
    AND status = 'aktif'
    AND (
      (
        p_enforce_limit
        AND role = 'guru'
        AND COALESCE(school_admin_access, false) = false
      )
      OR (
        NOT p_enforce_limit
        AND role IN ('guru', 'admin', 'admin_school', 'system_admin')
      )
    )
  RETURNING id, nama, role, school_id INTO appointed_user;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('reason', 'user_not_eligible');
  END IF;

  RETURN jsonb_build_object(
    'data',
    jsonb_build_object(
      'id', appointed_user.id,
      'nama', appointed_user.nama,
      'role', appointed_user.role,
      'school_id', appointed_user.school_id
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.appoint_system_admin(UUID, UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.appoint_system_admin(UUID, UUID, BOOLEAN) TO service_role;

COMMIT;

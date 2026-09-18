-- RLS leave_records untuk login custom No KP/WebAuthn.
-- Sesi aplikasi disahkan melalui token dalam jadual sessions.

CREATE OR REPLACE FUNCTION public.satria_current_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT s.user_id
  FROM public.sessions AS s
  JOIN public.users AS u ON u.id = s.user_id
  WHERE (
    s.token = COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-satria-session'
    OR s.token = COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-satria-admin-session'
  )
    AND s.expires_at > pg_catalog.now()
    AND u.status = 'aktif'
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.satria_current_user_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.satria_current_user_id() TO anon, authenticated;

ALTER TABLE public.leave_records ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.leave_records TO anon, authenticated;

ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
GRANT INSERT ON TABLE public.sessions TO anon, authenticated;

DROP POLICY IF EXISTS "anon_all_sessions" ON public.sessions;
DROP POLICY IF EXISTS "sessions_insert_custom" ON public.sessions;

CREATE POLICY "sessions_insert_custom" ON public.sessions
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.users AS u
      WHERE u.id = user_id
        AND u.status = 'aktif'
    )
    AND NULLIF(BTRIM(device_id), '') IS NOT NULL
    AND NULLIF(BTRIM(token), '') IS NOT NULL
    AND expires_at > pg_catalog.now()
    AND expires_at <= pg_catalog.now() + INTERVAL '24 hours'
  );

DROP POLICY IF EXISTS "sessions_read_current" ON public.sessions;
CREATE POLICY "sessions_read_current" ON public.sessions
  FOR SELECT TO anon, authenticated
  USING (
    token = COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-satria-session'
    OR token = COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-satria-admin-session'
  );

DROP POLICY IF EXISTS "anon_all_leave" ON public.leave_records;
DROP POLICY IF EXISTS "leave_records_admin_all" ON public.leave_records;
DROP POLICY IF EXISTS "leave_records_own_all" ON public.leave_records;
DROP POLICY IF EXISTS "leave_records_insert_own" ON public.leave_records;
DROP POLICY IF EXISTS "leave_records_read_own" ON public.leave_records;
DROP POLICY IF EXISTS "leave_records_update_own" ON public.leave_records;
DROP POLICY IF EXISTS "leave_records_insert_admin" ON public.leave_records;
DROP POLICY IF EXISTS "leave_records_read_own_or_admin" ON public.leave_records;
DROP POLICY IF EXISTS "leave_records_update_own_or_admin" ON public.leave_records;
DROP POLICY IF EXISTS "leave_records_delete_admin" ON public.leave_records;

CREATE POLICY "leave_records_insert_own" ON public.leave_records
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    user_id = public.satria_current_user_id()
  );

CREATE POLICY "leave_records_insert_admin" ON public.leave_records
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.users AS u
      WHERE u.id = public.satria_current_user_id()
        AND u.role = 'admin'
        AND u.status = 'aktif'
    )
    AND EXISTS (
      SELECT 1
      FROM public.users AS target_user
      WHERE target_user.id = user_id
        AND target_user.status = 'aktif'
    )
  );

CREATE POLICY "leave_records_read_own_or_admin" ON public.leave_records
  FOR SELECT TO anon, authenticated
  USING (
    user_id = public.satria_current_user_id()
    OR EXISTS (
      SELECT 1
      FROM public.users AS u
      WHERE u.id = public.satria_current_user_id()
        AND u.role = 'admin'
    )
  );

CREATE POLICY "leave_records_update_own_or_admin" ON public.leave_records
  FOR UPDATE TO anon, authenticated
  USING (
    user_id = public.satria_current_user_id()
    OR EXISTS (
      SELECT 1
      FROM public.users AS u
      WHERE u.id = public.satria_current_user_id()
        AND u.role = 'admin'
    )
  )
  WITH CHECK (
    user_id = public.satria_current_user_id()
    OR EXISTS (
      SELECT 1
      FROM public.users AS u
      WHERE u.id = public.satria_current_user_id()
        AND u.role = 'admin'
    )
  );

CREATE POLICY "leave_records_delete_admin" ON public.leave_records
  FOR DELETE TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.users AS u
      WHERE u.id = public.satria_current_user_id()
        AND u.role = 'admin'
    )
  );
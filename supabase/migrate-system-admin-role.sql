-- Allow the System Admin role while retaining existing supported role values.
-- Run manually in Supabase after taking a database backup.
BEGIN;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin', 'admin_school', 'guru', 'school_admin', 'system_admin', 'super_admin'));

COMMIT;

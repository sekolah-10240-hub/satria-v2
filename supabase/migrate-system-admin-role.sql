-- Allow the System Admin role while retaining existing supported role values.
-- Run only where system_admin is not already allowed; existing support is left unchanged.
BEGIN;

DO $$
DECLARE
  current_definition text;
BEGIN
  SELECT pg_get_constraintdef(oid)
    INTO current_definition
    FROM pg_constraint
   WHERE conrelid = 'public.users'::regclass
     AND conname = 'users_role_check';

  IF current_definition IS NULL OR current_definition NOT LIKE '%system_admin%' THEN
    ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
    ALTER TABLE public.users ADD CONSTRAINT users_role_check
      CHECK (role IN ('admin', 'admin_school', 'guru', 'school_admin', 'system_admin', 'super_admin'));
  END IF;
END;
$$;

COMMIT;

BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS school_admin_access boolean NOT NULL DEFAULT false;

COMMIT;

BEGIN;

CREATE TABLE IF NOT EXISTS public.system_admin_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  nama varchar(255) NOT NULL,
  no_kp varchar(12) NOT NULL CHECK (no_kp ~ '^[0-9]{12}$'),
  jawatan varchar(255),
  telefon varchar(20),
  emel varchar(255),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.users(id),
  review_note varchar(1000),
  created_user_id uuid REFERENCES public.users(id),
  CONSTRAINT system_admin_request_status_check CHECK (
    (status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL)
    OR (
      status IN ('approved','rejected')
      AND reviewed_at IS NOT NULL
      AND reviewed_by IS NOT NULL
    )
    OR (
      status = 'approved'
      AND reviewed_at IS NOT NULL
      AND reviewed_by IS NULL
    )
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS system_admin_request_pending_ic
  ON public.system_admin_requests(no_kp)
  WHERE status = 'pending';

ALTER TABLE public.system_admin_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.system_admin_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.system_admin_requests TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
